let currentActivityId = null;

async function loadActivities() {
  const activityList = document.getElementById('activityList');
  
  try {
    const activities = await api.getActivities();
    
    if (activities.length === 0) {
      activityList.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-state-icon">📅</div>
          <p>暂无活动，敬请期待</p>
        </div>
      `;
      return;
    }
    
    activityList.innerHTML = activities.map(activity => {
      const progress = activity.maxParticipants > 0 
        ? Math.min((activity.registeredCount / activity.maxParticipants) * 100, 100) 
        : 0;
      const isWaitlistMode = activity.status === 'full';
      const isDisabled = activity.status === 'closed' || activity.status === 'upcoming';
      
      const countDisplay = activity.waitlistCount > 0 
        ? `${activity.registeredCount}/${activity.maxParticipants}人 · 候补 ${activity.waitlistCount} 人`
        : `${activity.registeredCount}/${activity.maxParticipants}人`;
      
      return `
        <div class="activity-card">
          <div class="activity-card-header">
            <h3>${escapeHtml(activity.title)}</h3>
            <span class="status-badge ${getStatusClass(activity.status)}">${getStatusText(activity.status, activity.waitlistCount)}</span>
          </div>
          <div class="activity-card-body">
            <div class="activity-info">
              <div class="info-item">
                <span class="label">📅 时间</span>
                <span>${activity.activityDate || '待定'}</span>
              </div>
              <div class="info-item">
                <span class="label">📍 地点</span>
                <span>${activity.location || '待定'}</span>
              </div>
              <div class="info-item">
                <span class="label">💰 费用</span>
                <span>${activity.feeType === 'paid' ? `¥${activity.fee}` : '免费'}</span>
              </div>
              <div class="info-item">
                <span class="label">⏰ 报名</span>
                <span>${formatDateTime(activity.registrationStartTime)} - ${formatDateTime(activity.registrationEndTime)}</span>
              </div>
            </div>
            
            <div style="margin-bottom: 12px;">
              <div style="display: flex; justify-content: space-between; font-size: 13px; color: #666; margin-bottom: 6px;">
                <span>报名进度</span>
                <span>${countDisplay}</span>
              </div>
              <div class="progress-bar">
                <div class="progress-fill" style="width: ${progress}%"></div>
              </div>
            </div>
            
            ${activity.description ? `<p style="font-size: 13px; color: #666; margin-bottom: 16px;">${escapeHtml(activity.description)}</p>` : ''}
            
            <button class="btn ${isWaitlistMode ? 'btn-waitlist' : 'btn-primary'}" 
                    ${isDisabled ? 'disabled' : ''} 
                    onclick="openRegisterModal('${activity.id}', ${isWaitlistMode})">
              ${isDisabled ? getButtonText(activity.status) : (isWaitlistMode ? '加入候补' : '立即报名')}
            </button>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    activityList.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <div class="empty-state-icon">❌</div>
        <p>加载失败，请稍后重试</p>
      </div>
    `;
  }
}

let isWaitlistMode = false;

function getButtonText(status) {
  const map = {
    closed: '报名已结束',
    full: '名额已满',
    upcoming: '报名未开始'
  };
  return map[status] || '立即报名';
}

function openRegisterModal(activityId, waitlistMode = false) {
  currentActivityId = activityId;
  isWaitlistMode = waitlistMode;
  document.getElementById('registerModal').classList.add('active');
  document.getElementById('registerForm').reset();
  document.getElementById('alertBox').style.display = 'none';
  
  api.getActivity(activityId).then(activity => {
    const actionText = waitlistMode ? '加入候补' : '报名';
    document.getElementById('modalActivityTitle').textContent = `${activity.title} - ${actionText}`;
    document.getElementById('submitBtn').textContent = waitlistMode ? '提交候补' : '提交报名';
  });
}

function closeModal() {
  document.getElementById('registerModal').classList.remove('active');
  currentActivityId = null;
}

async function submitRegistration() {
  const form = document.getElementById('registerForm');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  const alertBox = document.getElementById('alertBox');
  
  try {
    const result = await api.register(currentActivityId, data);
    
    if (result.ok) {
      alertBox.className = 'alert alert-success';
      if (result.data.isWaitlist) {
        alertBox.textContent = `🎉 已加入候补队列！当前排在候补第 ${result.data.waitlistPosition} 位，如有空缺将自动递补`;
      } else {
        alertBox.textContent = '🎉 报名成功！';
      }
      alertBox.style.display = 'block';
      
      setTimeout(() => {
        closeModal();
        loadActivities();
      }, 2500);
    } else {
      alertBox.className = 'alert alert-error';
      alertBox.textContent = '❌ ' + result.data.error;
      alertBox.style.display = 'block';
    }
  } catch (err) {
    alertBox.className = 'alert alert-error';
    alertBox.textContent = '❌ 报名失败，请稍后重试';
    alertBox.style.display = 'block';
  }
}

function formatDateTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

document.addEventListener('DOMContentLoaded', () => {
  loadActivities();
});

document.getElementById('registerModal').addEventListener('click', (e) => {
  if (e.target.id === 'registerModal') {
    closeModal();
  }
});
