let editingActivityId = null;
let editingRegistrationId = null;
let currentActivities = [];
let selectedMemberIds = new Set();
let currentGroupsData = null;
let currentGroupIdToName = {};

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
    const [registrations, groupsData] = await Promise.all([
      api.getRegistrations(activityId),
      api.getGroups(activityId)
    ]);
    
    const groupIdToName = {};
    groupsData.groups.forEach(g => groupIdToName[g.id] = g.name);
    
    const activeRegistrations = registrations.filter(r => r.status !== 'cancelled');
    
    if (activeRegistrations.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">暂无报名记录</td></tr>';
      return;
    }
    
    tbody.innerHTML = activeRegistrations.map(reg => {
      const groupName = reg.groupId && groupIdToName[reg.groupId] ? groupIdToName[reg.groupId] : '未分组';
      return `
        <tr>
          <td>${escapeHtml(reg.name)}</td>
          <td>${reg.phone}</td>
          <td>${escapeHtml(reg.department || '-')}</td>
          <td>${escapeHtml(groupName)}${reg.groupLocked ? ' 🔒' : ''}</td>
          <td><span class="status-badge ${reg.checkedIn ? 'status-open' : 'status-upcoming'}">${reg.checkedIn ? '已签到' : '未签到'}</span></td>
          <td style="font-size: 12px; color: #999;">${formatDateTime(reg.createdAt)}</td>
          <td>
            <div class="action-buttons">
              <button class="btn btn-sm btn-secondary" onclick="editRegistration('${reg.id}')">编辑</button>
              <button class="btn btn-sm btn-danger" onclick="cancelRegistration('${reg.id}')">取消</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">加载失败</td></tr>';
  }
}

async function editRegistration(id) {
  editingRegistrationId = id;
  
  try {
    const activityId = document.getElementById('activitySelect').value;
    const [registrations, groupsData] = await Promise.all([
      api.getRegistrations(activityId),
      api.getGroups(activityId)
    ]);
    const reg = registrations.find(r => r.id === id);
    
    if (!reg) {
      alert('未找到报名记录');
      return;
    }
    
    const groupSelect = document.getElementById('editRegGroupSelect');
    let options = '<option value="">未分组</option>';
    groupsData.groups.forEach(g => {
      const selected = reg.groupId === g.id ? 'selected' : '';
      options += `<option value="${g.id}" ${selected}>${escapeHtml(g.name)}</option>`;
    });
    groupSelect.innerHTML = options;
    
    const form = document.getElementById('editRegistrationForm');
    form.name.value = reg.name;
    form.phone.value = reg.phone;
    form.email.value = reg.email || '';
    form.department.value = reg.department || '';
    form.groupId.value = reg.groupId || '';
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
  
  if (data.groupId) {
  } else {
    data.groupId = null;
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
    const [registrations, groupsData] = await Promise.all([
      api.getRegistrations(activityId),
      api.getGroups(activityId)
    ]);
    
    const groupIdToName = {};
    groupsData.groups.forEach(g => groupIdToName[g.id] = g.name);
    
    const activeRegistrations = registrations.filter(r => r.status !== 'cancelled');
    const checkedInCount = activeRegistrations.filter(r => r.checkedIn).length;
    
    statsEl.textContent = `已签到: ${checkedInCount}/${activeRegistrations.length}人`;
    
    if (activeRegistrations.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">暂无报名记录</td></tr>';
      return;
    }
    
    tbody.innerHTML = activeRegistrations.map(reg => {
      const groupName = reg.groupId && groupIdToName[reg.groupId] ? groupIdToName[reg.groupId] : '未分组';
      return `
        <tr>
          <td>${escapeHtml(reg.name)}</td>
          <td>${reg.phone}</td>
          <td>${escapeHtml(reg.department || '-')}</td>
          <td>${escapeHtml(groupName)}</td>
          <td><span class="status-badge ${reg.checkedIn ? 'status-open' : 'status-upcoming'}">${reg.checkedIn ? '已签到' : '未签到'}</span></td>
          <td style="font-size: 12px; color: #999;">${reg.checkedInAt ? formatDateTime(reg.checkedInAt) : '-'}</td>
          <td>
            ${reg.checkedIn 
              ? `<button class="btn btn-sm btn-secondary" onclick="doCheckOut('${reg.id}')">取消签到</button>`
              : `<button class="btn btn-sm btn-success" onclick="doCheckIn('${reg.id}')">签到</button>`
            }
          </td>
        </tr>
      `;
    }).join('');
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

document.getElementById('groupActivitySelect')?.addEventListener('change', () => {
  selectedMemberIds.clear();
  loadGroups();
});

async function loadGroups() {
  const activityId = document.getElementById('groupActivitySelect').value;
  const container = document.getElementById('groupsContainer');
  
  const batchBtns = ['batchMoveBtn', 'batchUngroupBtn', 'selectAllBtn', 'clearSelectionBtn'];
  batchBtns.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = activityId ? 'inline-block' : 'none';
  });
  
  document.getElementById('batchActionBar').style.display = 'none';
  
  if (!activityId) {
    container.innerHTML = '<div class="loading">请先选择活动</div>';
    currentGroupsData = null;
    currentGroupIdToName = {};
    return;
  }
  
  try {
    const data = await api.getGroups(activityId);
    currentGroupsData = data;
    
    currentGroupIdToName = {};
    data.groups.forEach(g => currentGroupIdToName[g.id] = g.name);
    
    const activity = currentActivities.find(a => a.id === activityId);
    if (activity) {
      document.getElementById('autoGroupCount').value = activity.groupCount || 4;
    }
    
    let html = '';
    
    if (data.ungrouped && data.ungrouped.length > 0) {
      html += renderGroupSection({
        id: 'ungrouped',
        name: '未分组',
        memberCount: data.ungroupedCount,
        members: data.ungrouped,
        isUngrouped: true
      });
    }
    
    if (data.groups.length === 0 && data.ungroupedCount === 0) {
      html = '<div class="empty-state">暂无报名人员</div>';
    } else {
      data.groups.forEach(group => {
        html += renderGroupSection({
          ...group,
          isUngrouped: false
        });
      });
    }
    
    container.innerHTML = html;
    updateSelectionUI();
    
    data.groups.forEach(group => {
      group.members?.forEach(m => {
        if (m.groupLocked) {
          const checkbox = document.getElementById(`check-${m.id}`);
          if (checkbox) checkbox.disabled = true;
        }
      });
    });
  } catch (err) {
    console.error(err);
    container.innerHTML = '<div class="empty-state">加载失败</div>';
  }
}

function renderGroupSection(group) {
  const maxDisplay = group.maxMembers ? `/${group.maxMembers}` : '';
  const isOver = group.maxMembers && group.memberCount > group.maxMembers;
  
  let headerActions = '';
  if (!group.isUngrouped) {
    headerActions = `
      <div style="display: flex; gap: 6px; align-items: center;">
        <button class="btn btn-xs btn-secondary" onclick="openEditGroupModal('${group.id}')" title="编辑">✏️</button>
        <button class="btn btn-xs btn-danger" onclick="deleteGroup('${group.id}')" title="删除">🗑️</button>
      </div>
    `;
  }
  
  const memberTags = group.members?.map(reg => {
    const isChecked = selectedMemberIds.has(reg.id);
    const isLocked = reg.groupLocked;
    const lockIcon = isLocked ? '🔒' : '';
    const deptInfo = reg.department ? ` (${escapeHtml(reg.department)})` : '';
    
    return `
      <label class="registrant-tag ${reg.checkedIn ? 'checked-in' : ''} ${isLocked ? 'locked' : ''} ${isChecked ? 'selected' : ''}" 
             title="${reg.phone}${deptInfo}${isLocked ? ' - 已锁定' : ''}">
        <input type="checkbox" 
               id="check-${reg.id}" 
               ${isChecked ? 'checked' : ''} 
               ${isLocked ? 'disabled' : ''}
               onchange="toggleMemberSelection('${reg.id}', this.checked)">
        <span>${lockIcon}${escapeHtml(reg.name)}${reg.checkedIn ? ' ✓' : ''}</span>
        <div class="tag-actions">
          ${!isLocked ? `
            <button type="button" class="tag-action-btn" onclick="event.stopPropagation(); openMoveMemberModal('${reg.id}', '${escapeHtml(reg.name)}')" title="移动">↔️</button>
            <button type="button" class="tag-action-btn" onclick="event.stopPropagation(); toggleMemberLock('${reg.id}')" title="锁定">🔒</button>
          ` : `
            <button type="button" class="tag-action-btn" onclick="event.stopPropagation(); toggleMemberLock('${reg.id}')" title="解锁">🔓</button>
          `}
        </div>
      </label>
    `;
  }).join('') || '';
  
  return `
    <div class="group-section" data-group-id="${group.id}">
      <div class="group-title">
        <span class="group-badge ${isOver ? 'over-capacity' : ''}">${escapeHtml(group.name)}</span>
        <span style="font-size: 14px; color: ${isOver ? '#d9534f' : '#999'}; font-weight: normal;">
          ${group.memberCount}${maxDisplay}人
        </span>
        ${headerActions}
      </div>
      <div class="registrant-list">
        ${memberTags || '<span style="color: #bbb; font-size: 13px;">（空组）</span>'}
      </div>
    </div>
  `;
}

function toggleMemberSelection(regId, checked) {
  if (checked) {
    selectedMemberIds.add(regId);
  } else {
    selectedMemberIds.delete(regId);
  }
  updateSelectionUI();
}

function updateSelectionUI() {
  const count = selectedMemberIds.size;
  const actionBar = document.getElementById('batchActionBar');
  const selectionCount = document.getElementById('selectionCount');
  
  if (count > 0) {
    actionBar.style.display = 'block';
    selectionCount.textContent = `已选择 ${count} 人`;
  } else {
    actionBar.style.display = 'none';
  }
}

function toggleSelectAll() {
  if (!currentGroupsData) return;
  
  const allMembers = [
    ...(currentGroupsData.ungrouped || []),
    ...currentGroupsData.groups.flatMap(g => g.members || [])
  ].filter(m => !m.groupLocked);
  
  const allSelected = allMembers.every(m => selectedMemberIds.has(m.id));
  
  if (allSelected) {
    allMembers.forEach(m => {
      selectedMemberIds.delete(m.id);
      const checkbox = document.getElementById(`check-${m.id}`);
      if (checkbox) checkbox.checked = false;
    });
  } else {
    allMembers.forEach(m => {
      selectedMemberIds.add(m.id);
      const checkbox = document.getElementById(`check-${m.id}`);
      if (checkbox) checkbox.checked = true;
    });
  }
  
  updateSelectionUI();
}

function clearSelection() {
  selectedMemberIds.clear();
  document.querySelectorAll('.registrant-tag input[type="checkbox"]').forEach(cb => {
    if (!cb.disabled) cb.checked = false;
  });
  updateSelectionUI();
}

function openCreateGroupModal() {
  const activityId = document.getElementById('groupActivitySelect').value;
  if (!activityId) {
    alert('请先选择活动');
    return;
  }
  document.getElementById('createGroupForm').reset();
  document.getElementById('createGroupAlertBox').style.display = 'none';
  document.getElementById('createGroupModal').classList.add('active');
}

function closeCreateGroupModal() {
  document.getElementById('createGroupModal').classList.remove('active');
}

async function createGroup() {
  const activityId = document.getElementById('groupActivitySelect').value;
  const form = document.getElementById('createGroupForm');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  const alertBox = document.getElementById('createGroupAlertBox');
  
  try {
    const result = await api.createGroup(activityId, data);
    if (result.ok) {
      alertBox.className = 'alert alert-success';
      alertBox.textContent = '创建成功！';
      alertBox.style.display = 'block';
      setTimeout(() => {
        closeCreateGroupModal();
        loadGroups();
      }, 500);
    } else {
      alertBox.className = 'alert alert-error';
      alertBox.textContent = '❌ ' + result.data.error;
      alertBox.style.display = 'block';
    }
  } catch (err) {
    alertBox.className = 'alert alert-error';
    alertBox.textContent = '❌ 创建失败，请稍后重试';
    alertBox.style.display = 'block';
  }
}

function openEditGroupModal(groupId) {
  const group = currentGroupsData?.groups?.find(g => g.id === groupId);
  if (!group) return;
  
  const form = document.getElementById('editGroupForm');
  form.groupId.value = group.id;
  form.name.value = group.name;
  form.maxMembers.value = group.maxMembers || 0;
  
  document.getElementById('editGroupAlertBox').style.display = 'none';
  document.getElementById('editGroupModal').classList.add('active');
}

function closeEditGroupModal() {
  document.getElementById('editGroupModal').classList.remove('active');
}

async function saveGroupEdit() {
  const form = document.getElementById('editGroupForm');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  const groupId = data.groupId;
  delete data.groupId;
  
  const alertBox = document.getElementById('editGroupAlertBox');
  
  try {
    const result = await api.updateGroup(groupId, data);
    if (result.ok) {
      alertBox.className = 'alert alert-success';
      alertBox.textContent = '保存成功！';
      alertBox.style.display = 'block';
      setTimeout(() => {
        closeEditGroupModal();
        loadGroups();
        loadRegistrations();
        loadCheckinList();
      }, 500);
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

async function deleteGroup(groupId) {
  const group = currentGroupsData?.groups?.find(g => g.id === groupId);
  if (!group) return;
  
  if (group.memberCount > 0) {
    alert('只能删除空组，请先移出所有成员');
    return;
  }
  
  if (!confirm(`确定要删除分组「${group.name}」吗？`)) {
    return;
  }
  
  try {
    const result = await api.deleteGroup(groupId);
    if (result.ok) {
      loadGroups();
    } else {
      alert('删除失败: ' + result.data.error);
    }
  } catch (err) {
    alert('删除失败');
  }
}

function openMoveMemberModal(regId, name) {
  document.getElementById('moveMemberId').value = regId;
  document.getElementById('moveMemberName').textContent = name;
  document.getElementById('moveMemberAlertBox').style.display = 'none';
  
  const select = document.getElementById('moveTargetGroupSelect');
  populateGroupSelect(select, true);
  
  document.getElementById('moveMemberModal').classList.add('active');
}

function closeMoveMemberModal() {
  document.getElementById('moveMemberModal').classList.remove('active');
}

function populateGroupSelect(select, includeUngrouped = true) {
  const groups = currentGroupsData?.groups || [];
  let options = includeUngrouped ? '<option value="">未分组</option>' : '';
  
  groups.forEach(g => {
    const capacity = g.maxMembers ? ` (${g.memberCount}/${g.maxMembers})` : ` (${g.memberCount})`;
    options += `<option value="${g.id}">${escapeHtml(g.name)}${capacity}</option>`;
  });
  
  select.innerHTML = options;
}

async function confirmMoveMember() {
  const regId = document.getElementById('moveMemberId').value;
  const targetGroupId = document.getElementById('moveTargetGroupSelect').value || null;
  const alertBox = document.getElementById('moveMemberAlertBox');
  
  try {
    const result = await api.moveMember(regId, targetGroupId);
    if (result.ok) {
      closeMoveMemberModal();
      loadGroups();
      loadRegistrations();
      loadCheckinList();
    } else {
      alertBox.className = 'alert alert-error';
      alertBox.textContent = '❌ ' + result.data.error;
      alertBox.style.display = 'block';
    }
  } catch (err) {
    alertBox.className = 'alert alert-error';
    alertBox.textContent = '❌ 移动失败，请稍后重试';
    alertBox.style.display = 'block';
  }
}

function openBatchMoveModal() {
  if (selectedMemberIds.size === 0) {
    alert('请先选择要移动的人员');
    return;
  }
  
  document.getElementById('batchMoveCount').textContent = selectedMemberIds.size;
  document.getElementById('batchMoveAlertBox').style.display = 'none';
  
  const select = document.getElementById('batchMoveTargetSelect');
  populateGroupSelect(select, true);
  
  document.getElementById('batchMoveModal').classList.add('active');
}

function closeBatchMoveModal() {
  document.getElementById('batchMoveModal').classList.remove('active');
}

async function confirmBatchMove() {
  const activityId = document.getElementById('groupActivitySelect').value;
  const targetGroupId = document.getElementById('batchMoveTargetSelect').value || null;
  const alertBox = document.getElementById('batchMoveAlertBox');
  
  try {
    const result = await api.batchMove(activityId, Array.from(selectedMemberIds), targetGroupId);
    if (result.ok) {
      closeBatchMoveModal();
      selectedMemberIds.clear();
      loadGroups();
      loadRegistrations();
      loadCheckinList();
    } else {
      alertBox.className = 'alert alert-error';
      alertBox.textContent = '❌ ' + result.data.error;
      alertBox.style.display = 'block';
    }
  } catch (err) {
    alertBox.className = 'alert alert-error';
    alertBox.textContent = '❌ 移动失败，请稍后重试';
    alertBox.style.display = 'block';
  }
}

async function batchUngroup() {
  if (selectedMemberIds.size === 0) {
    alert('请先选择要移出的人员');
    return;
  }
  
  if (!confirm(`确定要将选中的 ${selectedMemberIds.size} 人移回未分组吗？`)) {
    return;
  }
  
  const activityId = document.getElementById('groupActivitySelect').value;
  
  try {
    const result = await api.batchMove(activityId, Array.from(selectedMemberIds), null);
    if (result.ok) {
      selectedMemberIds.clear();
      loadGroups();
      loadRegistrations();
      loadCheckinList();
    } else {
      alert('操作失败: ' + result.data.error);
    }
  } catch (err) {
    alert('操作失败');
  }
}

async function toggleMemberLock(regId) {
  try {
    const result = await api.toggleLock(regId);
    if (result.ok) {
      loadGroups();
    } else {
      alert('操作失败: ' + result.data.error);
    }
  } catch (err) {
    alert('操作失败');
  }
}

function openAutoGroupModal() {
  const activityId = document.getElementById('groupActivitySelect').value;
  if (!activityId) {
    alert('请先选择活动');
    return;
  }
  
  const activity = currentActivities.find(a => a.id === activityId);
  if (activity) {
    document.getElementById('autoGroupCount').value = activity.groupCount || 4;
  }
  
  document.getElementById('autoGroupAlertBox').style.display = 'none';
  document.getElementById('autoGroupModal').classList.add('active');
}

function closeAutoGroupModal() {
  document.getElementById('autoGroupModal').classList.remove('active');
}

async function executeAutoGroup() {
  const activityId = document.getElementById('groupActivitySelect').value;
  const groupCount = parseInt(document.getElementById('autoGroupCount').value) || 4;
  const scatterByDepartment = document.getElementById('scatterByDept').checked;
  const respectLocks = document.getElementById('respectLocks').checked;
  
  const alertBox = document.getElementById('autoGroupAlertBox');
  
  if (!confirm(`确定要重新自动分组吗？${respectLocks ? '已锁定的成员将保持原位。' : ''}`)) {
    return;
  }
  
  try {
    const result = await api.autoGroup(activityId, { 
      groupCount, 
      scatterByDepartment, 
      respectLocks 
    });
    if (result.ok) {
      alertBox.className = 'alert alert-success';
      let msg = '分组完成！';
      if (result.data.lockedCount > 0) {
        msg += ` ${result.data.lockedCount} 名已锁定成员保持原位。`;
      }
      alertBox.textContent = msg;
      alertBox.style.display = 'block';
      setTimeout(() => {
        closeAutoGroupModal();
        loadGroups();
        loadRegistrations();
        loadCheckinList();
      }, 800);
    } else {
      alertBox.className = 'alert alert-error';
      alertBox.textContent = '❌ ' + result.data.error;
      alertBox.style.display = 'block';
    }
  } catch (err) {
    alertBox.className = 'alert alert-error';
    alertBox.textContent = '❌ 分组失败，请稍后重试';
    alertBox.style.display = 'block';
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

document.getElementById('createGroupModal').addEventListener('click', (e) => {
  if (e.target.id === 'createGroupModal') closeCreateGroupModal();
});

document.getElementById('editGroupModal').addEventListener('click', (e) => {
  if (e.target.id === 'editGroupModal') closeEditGroupModal();
});

document.getElementById('autoGroupModal').addEventListener('click', (e) => {
  if (e.target.id === 'autoGroupModal') closeAutoGroupModal();
});

document.getElementById('moveMemberModal').addEventListener('click', (e) => {
  if (e.target.id === 'moveMemberModal') closeMoveMemberModal();
});

document.getElementById('batchMoveModal').addEventListener('click', (e) => {
  if (e.target.id === 'batchMoveModal') closeBatchMoveModal();
});
