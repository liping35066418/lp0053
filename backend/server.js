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
const GROUPS_FILE = path.join(DATA_DIR, 'groups.json');

function migrateRegistrations(data) {
  let changed = false;
  const migrated = data.map(reg => {
    if (!reg.type) {
      changed = true;
      return {
        ...reg,
        type: 'official',
        waitlistJoinedAt: null,
        promotedAt: null,
        groupLocked: reg.groupLocked || false
      };
    }
    if (reg.groupLocked === undefined) {
      changed = true;
      return {
        ...reg,
        groupLocked: false
      };
    }
    return reg;
  });
  if (changed) {
    writeJsonFile(REGISTRATIONS_FILE, migrated);
  }
  return migrated;
}

function readJsonFile(filePath) {
  try {
    const data = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(data);
    if (filePath === REGISTRATIONS_FILE) {
      return migrateRegistrations(parsed);
    }
    return parsed;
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
  const officialCount = registrations.filter(r => r.status !== 'cancelled' && r.type !== 'waitlist').length;
  const isFull = officialCount >= activity.maxParticipants;

  if (now < startTime) return 'upcoming';
  if (now > endTime) return 'closed';
  if (isFull) return 'full';
  return 'open';
}

function getWaitlistPosition(registrationId, activityId) {
  const registrations = getRegistrationsByActivity(activityId);
  const waitlist = registrations
    .filter(r => r.status !== 'cancelled' && r.type === 'waitlist')
    .sort((a, b) => new Date(a.waitlistJoinedAt) - new Date(b.waitlistJoinedAt));
  const index = waitlist.findIndex(r => r.id === registrationId);
  return index >= 0 ? index + 1 : null;
}

function getRegistrationsByActivity(activityId) {
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  return registrations.filter(r => r.activityId === activityId);
}

function getGroupsByActivity(activityId) {
  const groups = readJsonFile(GROUPS_FILE);
  return groups.filter(g => g.activityId === activityId).sort((a, b) => a.sortOrder - b.sortOrder);
}

function getGroupMembersCount(groupId) {
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  return registrations.filter(r => r.groupId === groupId && r.status !== 'cancelled').length;
}

function canAddToGroup(groupId, count = 1) {
  const groups = readJsonFile(GROUPS_FILE);
  const group = groups.find(g => g.id === groupId);
  if (!group) return { allowed: false, reason: '分组不存在' };
  if (!group.maxMembers || group.maxMembers === 0) return { allowed: true };
  const currentCount = getGroupMembersCount(groupId);
  if (currentCount + count > group.maxMembers) {
    return { allowed: false, reason: `分组「${group.name}」人数已达上限 (${currentCount}/${group.maxMembers})` };
  }
  return { allowed: true };
}

function migrateGroupData(activityId) {
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const groups = readJsonFile(GROUPS_FILE);
  const activityRegistrations = registrations.filter(r => r.activityId === activityId && r.status !== 'cancelled');
  
  const existingGroups = groups.filter(g => g.activityId === activityId);
  if (existingGroups.length > 0) return;
  
  const usedGroupNumbers = [...new Set(activityRegistrations.filter(r => r.groupNumber).map(r => r.groupNumber))].sort((a, b) => a - b);
  
  let changed = false;
  usedGroupNumbers.forEach(num => {
    const newGroup = {
      id: uuidv4(),
      activityId,
      name: `第${num}组`,
      maxMembers: 0,
      sortOrder: num,
      createdAt: getCurrentTime(),
      updatedAt: getCurrentTime()
    };
    groups.push(newGroup);
    
    activityRegistrations.filter(r => r.groupNumber === num).forEach(reg => {
      const idx = registrations.findIndex(r => r.id === reg.id);
      if (idx !== -1) {
        registrations[idx].groupId = newGroup.id;
        registrations[idx].groupLocked = false;
        delete registrations[idx].groupNumber;
        changed = true;
      }
    });
  });
  
  activityRegistrations.filter(r => !r.groupNumber).forEach(reg => {
    const idx = registrations.findIndex(r => r.id === reg.id);
    if (idx !== -1) {
      registrations[idx].groupLocked = false;
      changed = true;
    }
  });
  
  if (changed || usedGroupNumbers.length > 0) {
    writeJsonFile(GROUPS_FILE, groups);
    writeJsonFile(REGISTRATIONS_FILE, registrations);
  }
}

app.get('/api/activities', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activitiesWithStatus = activities.map(activity => {
    const regs = getRegistrationsByActivity(activity.id);
    const officialCount = regs.filter(r => r.status !== 'cancelled' && r.type !== 'waitlist').length;
    const waitlistCount = regs.filter(r => r.status !== 'cancelled' && r.type === 'waitlist').length;
    return {
      ...activity,
      status: getActivityStatus(activity),
      registeredCount: officialCount,
      waitlistCount
    };
  });
  res.json(activitiesWithStatus);
});

app.get('/api/activities/:id', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activity = activities.find(a => a.id === req.params.id);
  if (!activity) {
    return res.status(404).json({ error: '活动不存在' });
  }
  const registrations = getRegistrationsByActivity(activity.id);
  const officialCount = registrations.filter(r => r.status !== 'cancelled' && r.type !== 'waitlist').length;
  const waitlistCount = registrations.filter(r => r.status !== 'cancelled' && r.type === 'waitlist').length;
  res.json({
    ...activity,
    status: getActivityStatus(activity),
    registeredCount: officialCount,
    waitlistCount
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
  const officialCount = activityRegistrations.filter(r => r.type !== 'waitlist').length;

  const { name, phone, email, department, remark } = req.body;
  
  if (!name || !phone) {
    return res.status(400).json({ error: '姓名和手机号为必填项' });
  }

  const existingRegistration = registrations.find(
    r => r.activityId === req.params.id && r.phone === phone && r.status !== 'cancelled'
  );
  
  if (existingRegistration) {
    if (existingRegistration.type === 'waitlist') {
      return res.status(400).json({ error: '该手机号已在候补队列中' });
    }
    return res.status(400).json({ error: '该手机号已报名此活动，请勿重复报名' });
  }

  const isFull = officialCount >= activity.maxParticipants;
  const isWaitlist = isFull;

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
    type: isWaitlist ? 'waitlist' : 'official',
    waitlistJoinedAt: isWaitlist ? getCurrentTime() : null,
    promotedAt: null,
    createdAt: getCurrentTime(),
    updatedAt: getCurrentTime()
  };

  registrations.push(newRegistration);
  writeJsonFile(REGISTRATIONS_FILE, registrations);

  if (isWaitlist) {
    const waitlistPosition = getWaitlistPosition(newRegistration.id, req.params.id);
    return res.status(201).json({
      ...newRegistration,
      waitlistPosition,
      isWaitlist: true
    });
  }

  res.status(201).json({
    ...newRegistration,
    isWaitlist: false
  });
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

  const cancelledReg = registrations[index];
  const wasOfficial = cancelledReg.type !== 'waitlist';
  const activityId = cancelledReg.activityId;

  registrations[index].status = 'cancelled';
  registrations[index].updatedAt = getCurrentTime();

  let promotedCount = 0;
  const promotedNames = [];

  if (wasOfficial) {
    const activities = readJsonFile(ACTIVITIES_FILE);
    const activity = activities.find(a => a.id === activityId);
    const now = new Date();
    const endTime = new Date(activity.registrationEndTime);

    if (now <= endTime) {
      const currentOfficialCount = registrations.filter(
        r => r.activityId === activityId && r.status !== 'cancelled' && r.type !== 'waitlist'
      ).length;
      const availableSlots = activity.maxParticipants - currentOfficialCount;

      if (availableSlots > 0) {
        const waitlist = registrations
          .filter(r => r.activityId === activityId && r.status !== 'cancelled' && r.type === 'waitlist')
          .sort((a, b) => new Date(a.waitlistJoinedAt) - new Date(b.waitlistJoinedAt));

        const toPromote = waitlist.slice(0, availableSlots);
        toPromote.forEach(reg => {
          const promoteIndex = registrations.findIndex(r => r.id === reg.id);
          if (promoteIndex !== -1) {
            registrations[promoteIndex].type = 'official';
            registrations[promoteIndex].promotedAt = getCurrentTime();
            registrations[promoteIndex].updatedAt = getCurrentTime();
            promotedCount++;
            promotedNames.push(reg.name);
          }
        });
      }
    }
  }

  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.json({ 
    message: promotedCount > 0 
      ? `已取消报名，候补人员 ${promotedNames.join('、')} 已自动递补转正` 
      : '已取消报名',
    promotedCount,
    promotedNames
  });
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

  if (registrations[index].type === 'waitlist') {
    return res.status(400).json({ error: '候补人员无法签到，请等待转正' });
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

app.put('/api/registrations/:id/group', (req, res) => {
  const { groupId } = req.body;
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const index = registrations.findIndex(r => r.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '报名记录不存在' });
  }

  if (groupId) {
    const check = canAddToGroup(groupId);
    if (!check.allowed) {
      return res.status(400).json({ error: check.reason });
    }
  }

  registrations[index].groupId = groupId || null;
  registrations[index].updatedAt = getCurrentTime();
  
  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.json(registrations[index]);
});

app.get('/api/activities/:id/groups', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activity = activities.find(a => a.id === req.params.id);
  
  if (!activity) {
    return res.status(404).json({ error: '活动不存在' });
  }

  migrateGroupData(req.params.id);

  const groups = getGroupsByActivity(req.params.id);
  const registrations = getRegistrationsByActivity(req.params.id);
  const activeRegistrations = registrations.filter(r => r.status !== 'cancelled' && r.type !== 'waitlist');

  const groupsWithMembers = groups.map(group => {
    const members = activeRegistrations.filter(r => r.groupId === group.id);
    return {
      ...group,
      memberCount: members.length,
      members
    };
  });

  const ungrouped = activeRegistrations.filter(r => !r.groupId);

  res.json({
    groups: groupsWithMembers,
    ungrouped,
    ungroupedCount: ungrouped.length
  });
});

app.post('/api/activities/:id/groups', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activity = activities.find(a => a.id === req.params.id);
  
  if (!activity) {
    return res.status(404).json({ error: '活动不存在' });
  }

  const { name, maxMembers } = req.body;
  
  if (!name || !name.trim()) {
    return res.status(400).json({ error: '组名不能为空' });
  }

  const groups = readJsonFile(GROUPS_FILE);
  const activityGroups = groups.filter(g => g.activityId === req.params.id);
  
  const duplicateName = activityGroups.find(g => g.name === name.trim());
  if (duplicateName) {
    return res.status(400).json({ error: '组名已存在' });
  }

  const maxSortOrder = activityGroups.length > 0 
    ? Math.max(...activityGroups.map(g => g.sortOrder)) 
    : 0;

  const newGroup = {
    id: uuidv4(),
    activityId: req.params.id,
    name: name.trim(),
    maxMembers: parseInt(maxMembers) || 0,
    sortOrder: maxSortOrder + 1,
    createdAt: getCurrentTime(),
    updatedAt: getCurrentTime()
  };

  groups.push(newGroup);
  writeJsonFile(GROUPS_FILE, groups);
  res.status(201).json(newGroup);
});

app.put('/api/groups/:id', (req, res) => {
  const groups = readJsonFile(GROUPS_FILE);
  const index = groups.findIndex(g => g.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '分组不存在' });
  }

  const { name, maxMembers } = req.body;
  
  if (name && name.trim()) {
    const duplicateName = groups.find(
      g => g.id !== req.params.id && 
           g.activityId === groups[index].activityId && 
           g.name === name.trim()
    );
    if (duplicateName) {
      return res.status(400).json({ error: '组名已存在' });
    }
    groups[index].name = name.trim();
  }

  if (maxMembers !== undefined) {
    const newMax = parseInt(maxMembers) || 0;
    if (newMax > 0) {
      const currentCount = getGroupMembersCount(req.params.id);
      if (currentCount > newMax) {
        return res.status(400).json({ 
          error: `当前组内已有 ${currentCount} 人，人数上限不能低于当前人数` 
        });
      }
    }
    groups[index].maxMembers = newMax;
  }

  groups[index].updatedAt = getCurrentTime();
  writeJsonFile(GROUPS_FILE, groups);
  res.json(groups[index]);
});

app.delete('/api/groups/:id', (req, res) => {
  const groups = readJsonFile(GROUPS_FILE);
  const groupIndex = groups.findIndex(g => g.id === req.params.id);
  
  if (groupIndex === -1) {
    return res.status(404).json({ error: '分组不存在' });
  }

  const memberCount = getGroupMembersCount(req.params.id);
  if (memberCount > 0) {
    return res.status(400).json({ error: '只能删除空组，请先移出所有成员' });
  }

  const deletedGroup = groups[groupIndex];
  groups.splice(groupIndex, 1);
  writeJsonFile(GROUPS_FILE, groups);
  res.json({ message: `已删除分组「${deletedGroup.name}」` });
});

app.put('/api/registrations/:id/move-group', (req, res) => {
  const { targetGroupId } = req.body;
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const index = registrations.findIndex(r => r.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '报名记录不存在' });
  }

  if (registrations[index].status === 'cancelled') {
    return res.status(400).json({ error: '已取消报名的人员无法调整分组' });
  }

  if (targetGroupId) {
    const check = canAddToGroup(targetGroupId);
    if (!check.allowed) {
      return res.status(400).json({ error: check.reason });
    }
  }

  registrations[index].groupId = targetGroupId || null;
  registrations[index].updatedAt = getCurrentTime();
  
  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.json(registrations[index]);
});

app.put('/api/activities/:id/batch-move', (req, res) => {
  const { registrationIds, targetGroupId } = req.body;
  
  if (!Array.isArray(registrationIds) || registrationIds.length === 0) {
    return res.status(400).json({ error: '请选择要移动的人员' });
  }

  if (targetGroupId) {
    const check = canAddToGroup(targetGroupId, registrationIds.length);
    if (!check.allowed) {
      return res.status(400).json({ error: check.reason });
    }
  }

  const registrations = readJsonFile(REGISTRATIONS_FILE);
  let movedCount = 0;

  registrationIds.forEach(regId => {
    const index = registrations.findIndex(r => r.id === regId);
    if (index !== -1 && registrations[index].status !== 'cancelled') {
      registrations[index].groupId = targetGroupId || null;
      registrations[index].updatedAt = getCurrentTime();
      movedCount++;
    }
  });

  writeJsonFile(REGISTRATIONS_FILE, registrations);
  res.json({ message: `已移动 ${movedCount} 人`, movedCount });
});

app.put('/api/registrations/:id/toggle-lock', (req, res) => {
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const index = registrations.findIndex(r => r.id === req.params.id);
  
  if (index === -1) {
    return res.status(404).json({ error: '报名记录不存在' });
  }

  registrations[index].groupLocked = !registrations[index].groupLocked;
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

  migrateGroupData(req.params.id);

  const { groupCount, scatterByDepartment = true, respectLocks = true } = req.body;
  const actualGroupCount = groupCount || activity.groupCount || 4;

  let groups = getGroupsByActivity(req.params.id);
  const allGroups = readJsonFile(GROUPS_FILE);
  
  if (groups.length === 0) {
    for (let i = 0; i < actualGroupCount; i++) {
      const newGroup = {
        id: uuidv4(),
        activityId: req.params.id,
        name: `第${i + 1}组`,
        maxMembers: 0,
        sortOrder: i + 1,
        createdAt: getCurrentTime(),
        updatedAt: getCurrentTime()
      };
      allGroups.push(newGroup);
    }
    writeJsonFile(GROUPS_FILE, allGroups);
    groups = getGroupsByActivity(req.params.id);
  }

  const groupIds = groups.map(g => g.id);
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  const activityRegistrations = registrations.filter(
    r => r.activityId === req.params.id && r.status !== 'cancelled' && r.type !== 'waitlist'
  );

  const lockedMembers = respectLocks 
    ? activityRegistrations.filter(r => r.groupLocked && r.groupId && groupIds.includes(r.groupId))
    : [];
  
  const lockedGroupCounts = {};
  groupIds.forEach(gid => lockedGroupCounts[gid] = 0);
  lockedMembers.forEach(m => {
    if (lockedGroupCounts[m.groupId] !== undefined) {
      lockedGroupCounts[m.groupId]++;
    }
  });

  const unlockedMembers = activityRegistrations.filter(r => !r.groupLocked || !r.groupId || !groupIds.includes(r.groupId));
  
  const targetTotal = activityRegistrations.length;
  const baseSize = Math.floor(targetTotal / groupIds.length);
  const remainder = targetTotal % groupIds.length;
  
  const targetSizes = {};
  groupIds.forEach((gid, idx) => {
    targetSizes[gid] = baseSize + (idx < remainder ? 1 : 0);
    const maxMembers = groups.find(g => g.id === gid)?.maxMembers || 0;
    if (maxMembers > 0 && targetSizes[gid] > maxMembers) {
      targetSizes[gid] = maxMembers;
    }
    if (targetSizes[gid] < lockedGroupCounts[gid]) {
      targetSizes[gid] = lockedGroupCounts[gid];
    }
  });

  let membersToDistribute = [...unlockedMembers];
  
  if (scatterByDepartment) {
    const deptMap = {};
    membersToDistribute.forEach(m => {
      const dept = m.department || '未填写';
      if (!deptMap[dept]) deptMap[dept] = [];
      deptMap[dept].push(m);
    });
    
    const depts = Object.keys(deptMap);
    depts.forEach(dept => {
      deptMap[dept].sort(() => Math.random() - 0.5);
    });
    
    membersToDistribute = [];
    let maxDeptSize = Math.max(...depts.map(d => deptMap[d].length));
    
    for (let i = 0; i < maxDeptSize; i++) {
      depts.sort(() => Math.random() - 0.5);
      depts.forEach(dept => {
        if (deptMap[dept][i]) {
          membersToDistribute.push(deptMap[dept][i]);
        }
      });
    }
  } else {
    membersToDistribute.sort(() => Math.random() - 0.5);
  }

  const currentCounts = { ...lockedGroupCounts };
  const availableSlots = {};
  groupIds.forEach(gid => {
    availableSlots[gid] = Math.max(0, targetSizes[gid] - currentCounts[gid]);
  });

  membersToDistribute.forEach(reg => {
    let assigned = false;
    
    const availableGroups = groupIds.filter(gid => availableSlots[gid] > 0);
    if (availableGroups.length === 0) {
      const maxMembersGroups = groupIds.filter(gid => {
        const maxM = groups.find(g => g.id === gid)?.maxMembers || 0;
        return maxM === 0 || currentCounts[gid] < maxM;
      });
      if (maxMembersGroups.length > 0) {
        availableGroups.push(...maxMembersGroups);
      }
    }
    
    if (availableGroups.length > 0) {
      let targetGroupId;
      if (scatterByDepartment && reg.department) {
        const deptCounts = {};
        availableGroups.forEach(gid => {
          deptCounts[gid] = registrations.filter(
            r => r.groupId === gid && 
                 r.department === reg.department && 
                 r.status !== 'cancelled'
          ).length;
        });
        const minDeptCount = Math.min(...Object.values(deptCounts));
        const candidates = availableGroups.filter(gid => deptCounts[gid] === minDeptCount);
        targetGroupId = candidates[Math.floor(Math.random() * candidates.length)];
      } else {
        const minCount = Math.min(...availableGroups.map(gid => currentCounts[gid]));
        const candidates = availableGroups.filter(gid => currentCounts[gid] === minCount);
        targetGroupId = candidates[Math.floor(Math.random() * candidates.length)];
      }
      
      const regIndex = registrations.findIndex(r => r.id === reg.id);
      if (regIndex !== -1) {
        registrations[regIndex].groupId = targetGroupId;
        registrations[regIndex].updatedAt = getCurrentTime();
        currentCounts[targetGroupId]++;
        if (availableSlots[targetGroupId] > 0) {
          availableSlots[targetGroupId]--;
        }
        assigned = true;
      }
    }
    
    if (!assigned) {
      const regIndex = registrations.findIndex(r => r.id === reg.id);
      if (regIndex !== -1) {
        registrations[regIndex].groupId = null;
        registrations[regIndex].updatedAt = getCurrentTime();
      }
    }
  });

  writeJsonFile(REGISTRATIONS_FILE, registrations);
  
  const result = registrations.filter(r => r.activityId === req.params.id);
  res.json({ 
    message: '分组完成', 
    registrations: result, 
    groupCount: groups.length,
    lockedCount: lockedMembers.length,
    scatterByDepartment,
    respectLocks
  });
});

app.get('/api/activities/:id/export', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const activity = activities.find(a => a.id === req.params.id);
  
  if (!activity) {
    return res.status(404).json({ error: '活动不存在' });
  }

  migrateGroupData(req.params.id);
  const groups = getGroupsByActivity(req.params.id);
  const groupMap = {};
  groups.forEach(g => groupMap[g.id] = g.name);

  const allRegistrations = getRegistrationsByActivity(req.params.id).filter(r => r.status !== 'cancelled');
  const officialRegistrations = allRegistrations.filter(r => r.type !== 'waitlist');
  const waitlistRegistrations = allRegistrations.filter(r => r.type === 'waitlist')
    .sort((a, b) => new Date(a.waitlistJoinedAt) - new Date(b.waitlistJoinedAt));
  
  const headers = ['序号', '身份', '姓名', '手机号', '邮箱', '部门', '分组', '签到状态', '签到时间', '候补排名', '备注'];
  
  let rows = [];
  officialRegistrations.forEach((r, i) => {
    rows.push([
      i + 1,
      '正式',
      r.name,
      r.phone,
      r.email,
      r.department,
      r.groupId && groupMap[r.groupId] ? groupMap[r.groupId] : '未分组',
      r.checkedIn ? '已签到' : '未签到',
      r.checkedInAt || '',
      '',
      r.remark
    ]);
  });
  
  waitlistRegistrations.forEach((r, i) => {
    rows.push([
      officialRegistrations.length + i + 1,
      '候补',
      r.name,
      r.phone,
      r.email,
      r.department,
      '-',
      '-',
      '-',
      `第${i + 1}位`,
      r.remark
    ]);
  });

  const csvContent = [headers, ...rows]
    .map(row => row.map(cell => `"${cell}"`).join(','))
    .join('\n');

  const bom = '\uFEFF';
  const filename = encodeURIComponent(`${activity.title}_报名名单.csv`);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${filename}`);
  res.send(bom + csvContent);
});

app.get('/api/stats', (req, res) => {
  const activities = readJsonFile(ACTIVITIES_FILE);
  const registrations = readJsonFile(REGISTRATIONS_FILE);
  
  const stats = {
    totalActivities: activities.length,
    totalRegistrations: registrations.filter(r => r.status !== 'cancelled' && r.type !== 'waitlist').length,
    totalCheckedIn: registrations.filter(r => r.checkedIn && r.type !== 'waitlist').length,
    totalCancelled: registrations.filter(r => r.status === 'cancelled').length,
    totalWaitlist: registrations.filter(r => r.status !== 'cancelled' && r.type === 'waitlist').length
  };
  
  res.json(stats);
});

app.listen(PORT, () => {
  console.log(`活动报名管理平台后端服务已启动: http://localhost:${PORT}`);
});
