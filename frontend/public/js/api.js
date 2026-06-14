const API_BASE = 'http://localhost:8713/api';

const api = {
  async getActivities() {
    const res = await fetch(`${API_BASE}/activities`);
    return res.json();
  },

  async getActivity(id) {
    const res = await fetch(`${API_BASE}/activities/${id}`);
    return res.json();
  },

  async createActivity(data) {
    const res = await fetch(`${API_BASE}/activities`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return { ok: res.ok, data: await res.json() };
  },

  async updateActivity(id, data) {
    const res = await fetch(`${API_BASE}/activities/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return { ok: res.ok, data: await res.json() };
  },

  async deleteActivity(id) {
    const res = await fetch(`${API_BASE}/activities/${id}`, {
      method: 'DELETE'
    });
    return { ok: res.ok, data: await res.json() };
  },

  async register(activityId, data) {
    const res = await fetch(`${API_BASE}/activities/${activityId}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return { ok: res.ok, data: await res.json() };
  },

  async getRegistrations(activityId) {
    const res = await fetch(`${API_BASE}/activities/${activityId}/registrations`);
    return res.json();
  },

  async updateRegistration(id, data) {
    const res = await fetch(`${API_BASE}/registrations/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return { ok: res.ok, data: await res.json() };
  },

  async cancelRegistration(id) {
    const res = await fetch(`${API_BASE}/registrations/${id}`, {
      method: 'DELETE'
    });
    return { ok: res.ok, data: await res.json() };
  },

  async checkIn(id) {
    const res = await fetch(`${API_BASE}/registrations/${id}/checkin`, {
      method: 'POST'
    });
    return { ok: res.ok, data: await res.json() };
  },

  async checkOut(id) {
    const res = await fetch(`${API_BASE}/registrations/${id}/checkout`, {
      method: 'POST'
    });
    return { ok: res.ok, data: await res.json() };
  },

  async getGroups(activityId) {
    const res = await fetch(`${API_BASE}/activities/${activityId}/groups`);
    return res.json();
  },

  async createGroup(activityId, data) {
    const res = await fetch(`${API_BASE}/activities/${activityId}/groups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return { ok: res.ok, data: await res.json() };
  },

  async updateGroup(groupId, data) {
    const res = await fetch(`${API_BASE}/groups/${groupId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return { ok: res.ok, data: await res.json() };
  },

  async deleteGroup(groupId) {
    const res = await fetch(`${API_BASE}/groups/${groupId}`, {
      method: 'DELETE'
    });
    return { ok: res.ok, data: await res.json() };
  },

  async moveMember(registrationId, targetGroupId) {
    const res = await fetch(`${API_BASE}/registrations/${registrationId}/move-group`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetGroupId })
    });
    return { ok: res.ok, data: await res.json() };
  },

  async batchMove(activityId, registrationIds, targetGroupId) {
    const res = await fetch(`${API_BASE}/activities/${activityId}/batch-move`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ registrationIds, targetGroupId })
    });
    return { ok: res.ok, data: await res.json() };
  },

  async toggleLock(registrationId) {
    const res = await fetch(`${API_BASE}/registrations/${registrationId}/toggle-lock`, {
      method: 'PUT'
    });
    return { ok: res.ok, data: await res.json() };
  },

  async autoGroup(activityId, options) {
    const res = await fetch(`${API_BASE}/activities/${activityId}/auto-group`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
    return { ok: res.ok, data: await res.json() };
  },

  async updateRegistrationGroup(id, groupId) {
    const res = await fetch(`${API_BASE}/registrations/${id}/group`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groupId })
    });
    return { ok: res.ok, data: await res.json() };
  },

  async exportRegistrations(activityId) {
    window.open(`${API_BASE}/activities/${activityId}/export`, '_blank');
  },

  async getStats() {
    const res = await fetch(`${API_BASE}/stats`);
    return res.json();
  }
};

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getStatusText(status, waitlistCount = 0) {
  const map = {
    open: '报名中',
    closed: '已结束',
    full: waitlistCount > 0 ? `名额已满·候补${waitlistCount}人` : '名额已满',
    upcoming: '未开始'
  };
  return map[status] || status;
}

function getStatusClass(status) {
  return `status-${status}`;
}
