let editingActivityId = null;
let editingRegistrationId = null;
let currentActivities = [];

async function initAdmin() {
  await loadStats();
  await loadActivities();
  await loadActivitySelects();
}

async function loadStats() {
  try {
    const stats = await api.getStats();
    document.getElementById('statActivities').textContent = stats.totalActivities;
    document.getElementById('statRegistrations').textContent = stats.totalRegistrations;
    document.getElementById('statCheckedIn').textContent = stats.totalCheckedIn;
    document.getElementById('statCancelled').textContent = stats.totalCancelled;
  } catch (err) {
    console.error('加载统计数据失败', err);
  }
}

async function loadActivities() {
  const tbody = document.getElementById('activityTableBody');
  
  try {
    const activities = await api.getActivities();
    currentActivities = activities;
    
    if (activities.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">暂无活动</td></tr>';
      return;
    }
    
    tbody.innerHTML = activities.map(activity => `
      <tr>
        <td><strong>${escapeHtml(activity.title)}</strong></td>
        <td style="font-size: 13px; color: #666;">
          ${formatDateTime(activity.registrationStartTime)}<br>
          ~ ${formatDateTime(activity.registrationEndTime)}
        </td>
        <td>${activity.registeredCount}/${activity.maxParticipants}</td>
        <td><span class="status-badge ${getStatusClass(activity.status)}">${getStatusText(activity.status)}</span></td>
        <td>${activity.feeType === 'paid' ? `¥${activity.fee}` : '免费'}</td>
        <td>
          <div class="action-buttons">
            <button class="btn btn-sm btn-secondary" onclick="viewRegistrations('${activity.id}')">报名</button>
            <button class="btn btn-sm btn-primary" onclick="editActivity('${activity.id}')">编辑</button>
            <button class="btn btn-sm btn-danger" onclick="deleteActivity('${activity.id}')">删除</button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">加载失败</td></tr>';
  }
}

async function loadActivitySelects() {
  try {
    const activities = await api.getActivities();
    
    const options = activities.map(a => `<option value="${a.id}">${escapeHtml(a.title)}</option>`).join('');
    
    document.getElementById('activitySelect').innerHTML = '<option value="">选择活动</option>' + options;
    document.getElementById('checkinActivitySelect').innerHTML = '<option value="">选择活动</option>' + options;
    document.getElementById('groupActivitySelect').innerHTML = '<option value="">选择活动</option>' + options;
  } catch (err) {
    console.error('加载活动列表失败', err);
  }
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
  
  document.querySelector(`.tab[data-tab="${tabName}"]`).classList.add('active');
  document.getElementById(tabName).classList.add('active');
}

function openCreateActivityModal() {
  editingActivityId = null;
  document.getElementById('activityModalTitle').textContent = '创建活动';
  document.getElementById('activityForm').reset();
  document.getElementById('activityAlertBox').style.display = 'none';
  
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  
  document.querySelector('[name="registrationStartTime"]').value = formatLocalDateTime(tomorrow);
  document.querySelector('[name="registrationEndTime"]').value = formatLocalDateTime(nextWeek);
  
  document.getElementById('activityModal').classList.add('active');
}

async function editActivity(id) {
  editingActivityId = id;
  document.getElementById('activityModalTitle').textContent = '编辑活动';
  document.getElementById('activityAlertBox').style.display = 'none';
  
  try {
    const activity = await api.getActivity(id);
    const form = document.getElementById('activityForm');
    
    form.title.value = activity.title || '';
    form.description.value = activity.description || '';
    form.maxParticipants.value = activity.maxParticipants || '';
    form.groupCount.value = activity.groupCount || 4;
    form.registrationStartTime.value = formatLocalDateTime(activity.registrationStartTime);
    form.registrationEndTime.value = formatLocalDateTime(activity.registrationEndTime);
    form.activityDate.value = activity.activityDate || '';
    form.location.value = activity.location || '';
    form.feeType.value = activity.feeType || 'free';
    form.fee.value = activity.fee || 0;
    
    document.getElementById('activityModal').classList.add('active');
  } catch (err) {
    alert('加载活动信息失败');
  }
}

function closeActivityModal() {
  document.getElementById('activityModal').classList.remove('active');
  editingActivityId = null;
}

async function saveActivity() {
  const form = document.getElementById('activityForm');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  data.maxParticipants = parseInt(data.maxParticipants);
  data.groupCount = parseInt(data.groupCount) || 4;
  data.fee = parseFloat(data.fee) || 0;
  
  const alertBox = document.getElementById('activityAlertBox');
  
  try {
    let result;
    if (editingActivityId) {
      result = await api.updateActivity(editingActivityId, data);
    } else {
      result = await api.createActivity(data);
    }
    
    if (result.ok) {
      alertBox.className = 'alert alert-success';
      alertBox.textContent = '保存成功！';
      alertBox.style.display = 'block';
      
      setTimeout(() => {
        closeActivityModal();
        loadActivities();
        loadActivitySelects();
        loadStats();
      }, 1000);
    } else {
      alertBox.className = 'alert alert-error';
      alertBox.textContent = '❌ ' + result.data.error;
      alertBox.style.display = 'block';
    }
  } catch (err) {
    alertBox.className = 'alert alert-error';
    alertBox.textContent = '❌ 保存失败，请稍后重试';
    alertBox.style.display = 'block';
  }
}

async function deleteActivity(id) {
  if (!confirm('确定要删除这个活动吗？相关的报名记录也会被删除。')) {
    return;
  }
  
  try {
    const result = await api.deleteActivity(id);
    if (result.ok) {
      loadActivities();
      loadActivitySelects();
      loadStats();
    } else {
      alert('删除失败: ' + result.data.error);
    }
  } catch (err) {
    alert('删除失败');
  }
}

async function viewRegistrations(activityId) {
  document.getElementById('activitySelect').value = activityId;
  switchTab('registrations');
  await loadRegistrations();
}

document.getElementById('activitySelect')?.addEventListener('change', loadRegistrations);

async function loadRegistrations() {
  const activityId = document.getElementById('activitySelect').value;
  const tbody = document.getElementById('registrationTableBody');
  
  if (!activityId) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">请先选择活动</td></tr>';
    return;
  }
  
  try {
    const registrations = await api.getRegistrations(activityId);
    const activeRegistrations = registrations.filter(r => r.status !== 'cancelled');
    
    if (activeRegistrations.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">暂无报名记录</td></tr>';
      return;
    }
    
    tbody.innerHTML = activeRegistrations.map(reg => `
      <tr>
        <td>${escapeHtml(reg.name)}</td>
        <td>${reg.phone}</td>
        <td>${escapeHtml(reg.department || '-')}</td>
        <td>${reg.groupNumber ? `第${reg.groupNumber}组` : '未分组'}</td>
        <td><span class="status-badge ${reg.checkedIn ? 'status-open' : 'status-upcoming'}">${reg.checkedIn ? '已签到' : '未签到'}</span></td>
        <td style="font-size: 12px; color: #999;">${formatDateTime(reg.createdAt)}</td>
        <td>
          <div class="action-buttons">
            <button class="btn btn-sm btn-secondary" onclick="editRegistration('${reg.id}')">编辑</button>
            <button class="btn btn-sm btn-danger" onclick="cancelRegistration('${reg.id}')">取消</button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">加载失败</td></tr>';
  }
}

async function editRegistration(id) {
  editingRegistrationId = id;
  
  try {
    const registrations = await api.getRegistrations(document.getElementById('activitySelect').value);
    const reg = registrations.find(r => r.id === id);
    
    if (!reg) {
      alert('未找到报名记录');
      return;
    }
    
    const form = document.getElementById('editRegistrationForm');
    form.name.value = reg.name;
    form.phone.value = reg.phone;
    form.email.value = reg.email || '';
    form.department.value = reg.department || '';
    form.groupNumber.value = reg.groupNumber || '';
    form.remark.value = reg.remark || '';
    
    document.getElementById('editRegistrationModal').classList.add('active');
  } catch (err) {
    alert('加载报名信息失败');
  }
}

function closeEditRegistrationModal() {
  document.getElementById('editRegistrationModal').classList.remove('active');
  editingRegistrationId = null;
}

async function saveRegistration() {
  const form = document.getElementById('editRegistrationForm');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  if (data.groupNumber) {
    data.groupNumber = parseInt(data.groupNumber);
  } else {
    delete data.groupNumber;
  }
  
  try {
    const result = await api.updateRegistration(editingRegistrationId, data);
    if (result.ok) {
      closeEditRegistrationModal();
      loadRegistrations();
      loadCheckinList();
      loadGroups();
    } else {
      alert('保存失败: ' + result.data.error);
    }
  } catch (err) {
    alert('保存失败');
  }
}

async function cancelRegistration(id) {
  if (!confirm('确定要取消这个报名吗？')) {
    return;
  }
  
  try {
    const result = await api.cancelRegistration(id);
    if (result.ok) {
      loadRegistrations();
      loadActivities();
      loadStats();
    } else {
      alert('取消失败: ' + result.data.error);
    }
  } catch (err) {
    alert('取消失败');
  }
}

function exportRegistrations() {
  const activityId = document.getElementById('activitySelect').value;
  if (!activityId) {
    alert('请先选择活动');
    return;
  }
  api.exportRegistrations(activityId);
}

document.getElementById('checkinActivitySelect')?.addEventListener('change', loadCheckinList);

async function loadCheckinList() {
  const activityId = document.getElementById('checkinActivitySelect').value;
  const tbody = document.getElementById('checkinTableBody');
  const statsEl = document.getElementById('checkinStats');
  
  if (!activityId) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">请先选择活动</td></tr>';
    statsEl.textContent = '';
    return;
  }
  
  try {
    const registrations = await api.getRegistrations(activityId);
    const activeRegistrations = registrations.filter(r => r.status !== 'cancelled');
    const checkedInCount = activeRegistrations.filter(r => r.checkedIn).length;
    
    statsEl.textContent = `已签到: ${checkedInCount}/${activeRegistrations.length}人`;
    
    if (activeRegistrations.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">暂无报名记录</td></tr>';
      return;
    }
    
    tbody.innerHTML = activeRegistrations.map(reg => `
      <tr>
        <td>${escapeHtml(reg.name)}</td>
        <td>${reg.phone}</td>
        <td>${escapeHtml(reg.department || '-')}</td>
        <td>${reg.groupNumber ? `第${reg.groupNumber}组` : '未分组'}</td>
        <td><span class="status-badge ${reg.checkedIn ? 'status-open' : 'status-upcoming'}">${reg.checkedIn ? '已签到' : '未签到'}</span></td>
        <td style="font-size: 12px; color: #999;">${reg.checkedInAt ? formatDateTime(reg.checkedInAt) : '-'}</td>
        <td>
          ${reg.checkedIn 
            ? `<button class="btn btn-sm btn-secondary" onclick="doCheckOut('${reg.id}')">取消签到</button>`
            : `<button class="btn btn-sm btn-success" onclick="doCheckIn('${reg.id}')">签到</button>`
          }
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">加载失败</td></tr>';
  }
}

async function doCheckIn(id) {
  try {
    const result = await api.checkIn(id);
    if (result.ok) {
      loadCheckinList();
      loadStats();
    } else {
      alert('签到失败: ' + result.data.error);
    }
  } catch (err) {
    alert('签到失败');
  }
}

async function doCheckOut(id) {
  try {
    const result = await api.checkOut(id);
    if (result.ok) {
      loadCheckinList();
      loadStats();
    } else {
      alert('操作失败: ' + result.data.error);
    }
  } catch (err) {
    alert('操作失败');
  }
}

document.getElementById('groupActivitySelect')?.addEventListener('change', loadGroups);

async function loadGroups() {
  const activityId = document.getElementById('groupActivitySelect').value;
  const container = document.getElementById('groupsContainer');
  
  if (!activityId) {
    container.innerHTML = '<div class="loading">请先选择活动</div>';
    return;
  }
  
  try {
    const registrations = await api.getRegistrations(activityId);
    const activeRegistrations = registrations.filter(r => r.status !== 'cancelled');
    const activity = currentActivities.find(a => a.id === activityId);
    const groupCount = activity?.groupCount || 4;
    
    const groups = {};
    const ungrouped = [];
    
    activeRegistrations.forEach(reg => {
      if (reg.groupNumber) {
        if (!groups[reg.groupNumber]) {
          groups[reg.groupNumber] = [];
        }
        groups[reg.groupNumber].push(reg);
      } else {
        ungrouped.push(reg);
      }
    });
    
    let html = '';
    
    if (ungrouped.length > 0) {
      html += `
        <div class="ungrouped-section">
          <div class="ungrouped-title">未分组 (${ungrouped.length}人)</div>
          <div class="registrant-list">
            ${ungrouped.map(reg => `
              <span class="registrant-tag ${reg.checkedIn ? 'checked-in' : ''}" title="${reg.phone}">
                ${escapeHtml(reg.name)}${reg.checkedIn ? ' ✓' : ''}
              </span>
            `).join('')}
          </div>
        </div>
      `;
    }
    
    const sortedGroups = Object.keys(groups).sort((a, b) => a - b);
    
    if (sortedGroups.length === 0 && ungrouped.length === 0) {
      html = '<div class="empty-state">暂无报名人员</div>';
    } else {
      sortedGroups.forEach(groupNum => {
        const groupMembers = groups[groupNum];
        html += `
          <div class="group-section">
            <div class="group-title">
              <span class="group-badge">第${groupNum}组</span>
              <span style="font-size: 14px; color: #999; font-weight: normal;">${groupMembers.length}人</span>
            </div>
            <div class="registrant-list">
              ${groupMembers.map(reg => `
                <span class="registrant-tag ${reg.checkedIn ? 'checked-in' : ''}" title="${reg.phone}">
                  ${escapeHtml(reg.name)}${reg.checkedIn ? ' ✓' : ''}
                </span>
              `).join('')}
            </div>
          </div>
        `;
      });
    }
    
    container.innerHTML = html;
  } catch (err) {
    container.innerHTML = '<div class="empty-state">加载失败</div>';
  }
}

async function autoGroup() {
  const activityId = document.getElementById('groupActivitySelect').value;
  const groupCount = parseInt(document.getElementById('groupCount').value) || 4;
  
  if (!activityId) {
    alert('请先选择活动');
    return;
  }
  
  try {
    const result = await api.autoGroup(activityId, groupCount);
    if (result.ok) {
      alert('分组完成！');
      loadGroups();
      loadRegistrations();
    } else {
      alert('分组失败: ' + result.data.error);
    }
  } catch (err) {
    alert('分组失败');
  }
}

function formatLocalDateTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

document.addEventListener('DOMContentLoaded', initAdmin);

document.getElementById('activityModal').addEventListener('click', (e) => {
  if (e.target.id === 'activityModal') closeActivityModal();
});

document.getElementById('editRegistrationModal').addEventListener('click', (e) => {
  if (e.target.id === 'editRegistrationModal') closeEditRegistrationModal();
});
