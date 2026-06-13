const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 8713;

app.use(cors());
app.use(express.json());

const DATA_DIR = path.join(__dirname, 'data');
const ACTIVITIES_FILE = path.join(DATA_DIR, 'activities.json');
const REGISTRATIONS_FILE = path.join(DATA_DIR, 'registrations.json');

function readJsonFile(filePath) {
  try {
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    return [];
  }
}

function writeJsonFile(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function getCurrentTime() {
  return new Date().toISOString();
}

function getActivityStatus(activity) {
  const now = new Date();
  const startTime = new Date(activity.registrationStartTime);
  const endTime = new Date(activity.registrationEndTime);
  const registrations = getRegistrationsByActivity(activity.id);
  const registeredCount = registrations.filter(r => r.status !== 'cancelled').length;
  const isFull = registeredCount >= activity.maxParticipants;

  if (now < startTime) return 'upcoming';
  if (now > endTime) return 'closed';
  if (isFull) return 'full';
  return 'open';
}

function getRegistrationsByActivity(activityId) {
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  return registrations.filter(r => r.activityId === activityId);
}

app.get('/api/activities', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activitiesWithStatus = activities.map(activity => ({
    ...activity,
    status: getActivityStatus(activity),
    registeredCount: getRegistrationsByActivity(activity.id).filter(r => r.status !== 'cancelled').length
  }));
  res.json(activitiesWithStatus);
});

app.get('/api/activities/:id', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activity = activities.find(a => a.id === req.params.id);
  if (!activity) {
    return res.status(404).json({ error: '活动不存在' });
  }
  const registrations = getRegistrationsByActivity(activity.id);
  res.json({
    ...activity,
    status: getActivityStatus(activity),
    registeredCount: registrations.filter(r => r.status !== 'cancelled').length
  });
});

app.post('/api/activities', (req, res) => {
  const { title, description, maxParticipants, registrationStartTime, registrationEndTime, fee, feeType, location, activityDate, groupCount } = req.body;
  
  if (!title || !maxParticipants || !registrationStartTime || !registrationEndTime) {
    return res.status(400).json({ error: '缺少必填字段' });
  }

  const activities = readJsonFile(ACTIVITIES_FILE);
  const newActivity = {
    id: uuidv4(),
    title,
    description: description || '',
    maxParticipants: parseInt(maxParticipants),
    registrationStartTime,
    registrationEndTime,
    fee: fee || 0,
    feeType: feeType || 'free',
    location: location || '',
    activityDate: activityDate || '',
    groupCount: groupCount || 1,
    createdAt: getCurrentTime(),
    updatedAt: getCurrentTime()
  };
  
  activities.push(newActivity);
  writeJsonFile(ACTIVITIES_FILE, activities);
  res.status(201).json(newActivity);
});

app.put('/api/activities/:id', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const index = activities.findIndex(a => a.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '活动不存在' });
  }

  activities[index] = {
    ...activities[index],
    ...req.body,
    id: activities[index].id,
    createdAt: activities[index].createdAt,
    updatedAt: getCurrentTime()
  };
  
  writeJsonFile(ACTIVITIES_FILE, activities);
  res.json(activities[index]);
});

app.delete('/api/activities/:id', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const filtered = activities.filter(a => a.id !== req.params.id);
  
  if (filtered.length === activities.length) {
    return res.status(404).json({ error: '活动不存在' });
  }
  
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const filteredRegistrations = registrations.filter(r => r.activityId !== req.params.id);
  
  writeJsonFile(ACTIVITIES_FILE, filtered);
  writeJsonFile(REGISTRATIONS_FILE, filteredRegistrations);
  res.json({ message: '删除成功' });
});

app.post('/api/activities/:id/register', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activity = activities.find(a => a.id === req.params.id);
  
  if (!activity) {
    return res.status(404).json({ error: '活动不存在' });
  }

  const now = new Date();
  const startTime = new Date(activity.registrationStartTime);
  const endTime = new Date(activity.registrationEndTime);

  if (now < startTime) {
    return res.status(400).json({ error: '报名尚未开始' });
  }

  if (now > endTime) {
    return res.status(400).json({ error: '报名已结束' });
  }

  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const activityRegistrations = registrations.filter(r => r.activityId === req.params.id && r.status !== 'cancelled');

  if (activityRegistrations.length >= activity.maxParticipants) {
    return res.status(400).json({ error: '名额已满' });
  }

  const { name, phone, email, department, remark } = req.body;
  
  if (!name || !phone) {
    return res.status(400).json({ error: '姓名和手机号为必填项' });
  }

  const existingRegistration = registrations.find(
    r => r.activityId === req.params.id && r.phone === phone && r.status !== 'cancelled'
  );
  
  if (existingRegistration) {
    return res.status(400).json({ error: '该手机号已报名此活动，请勿重复报名' });
  }

  const newRegistration = {
    id: uuidv4(),
    activityId: req.params.id,
    name,
    phone,
    email: email || '',
    department: department || '',
    remark: remark || '',
    groupNumber: null,
    status: 'registered',
    checkedIn: false,
    checkedInAt: null,
    createdAt: getCurrentTime(),
    updatedAt: getCurrentTime()
  };

  registrations.push(newRegistration);
  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.status(201).json(newRegistration);
});

app.get('/api/activities/:id/registrations', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activity = activities.find(a => a.id === req.params.id);
  
  if (!activity) {
    return res.status(404).json({ error: '活动不存在' });
  }

  const registrations = getRegistrationsByActivity(req.params.id);
  res.json(registrations);
});

app.put('/api/registrations/:id', (req, res) => {
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const index = registrations.findIndex(r => r.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '报名记录不存在' });
  }

  registrations[index] = {
    ...registrations[index],
    ...req.body,
    id: registrations[index].id,
    activityId: registrations[index].activityId,
    createdAt: registrations[index].createdAt,
    updatedAt: getCurrentTime()
  };
  
  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.json(registrations[index]);
});

app.delete('/api/registrations/:id', (req, res) => {
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const index = registrations.findIndex(r => r.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '报名记录不存在' });
  }

  registrations[index].status = 'cancelled';
  registrations[index].updatedAt = getCurrentTime();
  
  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.json({ message: '已取消报名' });
});

app.post('/api/registrations/:id/checkin', (req, res) => {
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const index = registrations.findIndex(r => r.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '报名记录不存在' });
  }

  if (registrations[index].status === 'cancelled') {
    return res.status(400).json({ error: '该报名已取消，无法签到' });
  }

  registrations[index].checkedIn = true;
  registrations[index].checkedInAt = getCurrentTime();
  registrations[index].updatedAt = getCurrentTime();
  
  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.json(registrations[index]);
});

app.post('/api/registrations/:id/checkout', (req, res) => {
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const index = registrations.findIndex(r => r.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '报名记录不存在' });
  }

  registrations[index].checkedIn = false;
  registrations[index].checkedInAt = null;
  registrations[index].updatedAt = getCurrentTime();
  
  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.json(registrations[index]);
});

app.post('/api/activities/:id/auto-group', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activity = activities.find(a => a.id === req.params.id);
  
  if (!activity) {
    return res.status(404).json({ error: '活动不存在' });
  }

  const { groupCount } = req.body;
  const actualGroupCount = groupCount || activity.groupCount || 1;

  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const activityRegistrations = registrations.filter(
    r => r.activityId === req.params.id && r.status !== 'cancelled'
  );

  const shuffled = [...activityRegistrations].sort(() => Math.random() - 0.5);
  
  shuffled.forEach((reg, index) => {
    const groupNumber = (index % actualGroupCount) + 1;
    const regIndex = registrations.findIndex(r => r.id === reg.id);
    if (regIndex !== -1) {
      registrations[regIndex].groupNumber = groupNumber;
      registrations[regIndex].updatedAt = getCurrentTime();
    }
  });

  writeJsonFile(REGISTRATIONS_FILE, registrations);
  
  const result = registrations.filter(r => r.activityId === req.params.id);
  res.json({ message: '分组完成', registrations: result, groupCount: actualGroupCount });
});

app.put('/api/registrations/:id/group', (req, res) => {
  const { groupNumber } = req.body;
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const index = registrations.findIndex(r => r.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '报名记录不存在' });
  }

  registrations[index].groupNumber = groupNumber;
  registrations[index].updatedAt = getCurrentTime();
  
  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.json(registrations[index]);
});

app.get('/api/activities/:id/export', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activity = activities.find(a => a.id === req.params.id);
  
  if (!activity) {
    return res.status(404).json({ error: '活动不存在' });
  }

  const registrations = getRegistrationsByActivity(req.params.id).filter(r => r.status !== 'cancelled');
  
  const headers = ['序号', '姓名', '手机号', '邮箱', '部门', '分组', '签到状态', '签到时间', '备注'];
  const rows = registrations.map((r, i) => [
    i + 1,
    r.name,
    r.phone,
    r.email,
    r.department,
    r.groupNumber ? `第${r.groupNumber}组` : '未分组',
    r.checkedIn ? '已签到' : '未签到',
    r.checkedInAt || '',
    r.remark
  ]);

  const csvContent = [headers, ...rows]
    .map(row => row.map(cell => `"${cell}"`).join(','))
    .join('\n');

  const bom = '\uFEFF';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${activity.title}_报名名单.csv"`);
  res.send(bom + csvContent);
});

app.get('/api/stats', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  
  const stats = {
    totalActivities: activities.length,
    totalRegistrations: registrations.filter(r => r.status !== 'cancelled').length,
    totalCheckedIn: registrations.filter(r => r.checkedIn).length,
    totalCancelled: registrations.filter(r => r.status === 'cancelled').length
  };
  
  res.json(stats);
});

app.listen(PORT, () => {
  console.log(`活动报名管理平台后端服务已启动: http://localhost:${PORT}`);
});
