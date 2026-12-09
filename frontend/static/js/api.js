(function () {
  const TOKEN_KEY = 'ev_smartcharge_token';
  const USER_KEY = 'ev_smartcharge_user';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function request(path, options = {}) {
    const token = getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(path, {
      ...options,
      headers,
    });

    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok) {
      const detail =
        (data && (typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail))) ||
        `Request failed (${res.status})`;
      const err = new Error(detail);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  window.EVApi = {
    getToken,
    setSession,
    clearSession,
    getStoredUser,
    // Auth
    register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
    login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
    me: () => request('/api/auth/me'),
    logout: () => request('/api/auth/logout', { method: 'POST' }),
    // Dashboard
    dashboardSummary: () => request('/api/dashboard/summary'),
    // Stations
    getStations: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, v);
      });
      const q = qs.toString();
      return request(`/api/stations${q ? '?' + q : ''}`);
    },
    getStation: (id) => request(`/api/stations/${id}`),
    checkAvailability: (id) => request(`/api/stations/${id}/availability`),
    // Notifications & Waiting List
    requestNotification: (payload) =>
      request('/api/notifications/request', { method: 'POST', body: JSON.stringify(payload) }),
    getNotifications: () => request('/api/notifications'),
    markNotificationRead: (id) => request(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    markAllNotificationsRead: () => request('/api/notifications/mark-all-read', { method: 'POST' }),
    getWaitingList: () => request('/api/notifications/waiting-list'),
    cancelWaitingList: (id) => request(`/api/notifications/waiting-list/${id}`, { method: 'DELETE' }),
    getNotificationIntegrationStatus: () => request('/api/notifications/integration-status'),
    // Reservations & Sessions
    getReservations: () => request('/api/reservations'),
    createReservation: (payload) =>
      request('/api/reservations', { method: 'POST', body: JSON.stringify(payload) }),
    cancelReservation: (id) => request(`/api/reservations/${id}/cancel`, { method: 'PATCH' }),
    getSessions: () => request('/api/reservations/sessions'),
    // Predictions & ML
    getForecast: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, v);
      });
      return request(`/api/predictions/forecast?${qs.toString()}`);
    },
    getModelMetrics: () => request('/api/predictions/metrics'),
    getPeakHours: () => request('/api/predictions/peak-hours'),
    // Admin
    adminOverview: () => request('/api/admin/overview'),
    adminUsers: () => request('/api/admin/users'),
    adminAddStation: (payload) =>
      request('/api/admin/stations', { method: 'POST', body: JSON.stringify(payload) }),
    adminUpdateStation: (id, payload) =>
      request(`/api/admin/stations/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    adminDeleteStation: (id) => request(`/api/admin/stations/${id}`, { method: 'DELETE' }),
    adminUpdateSlotStatus: (slotId, status) =>
      request(`/api/admin/slots/${slotId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    adminSimulateStation: (stationId, targetState) =>
      request(`/api/admin/stations/${stationId}/simulate-availability`, {
        method: 'POST',
        body: JSON.stringify({ target_state: targetState }),
      }),
    adminStartSession: (stationId, slotId) =>
      request(`/api/admin/sessions/start?station_id=${stationId}&slot_id=${slotId}`, { method: 'POST' }),
    adminCompleteSession: (sessionId) =>
      request(`/api/admin/sessions/${sessionId}/complete`, { method: 'POST' }),
    adminSessions: () => request('/api/admin/sessions'),
    adminReservations: () => request('/api/admin/reservations'),
    adminWaitingList: () => request('/api/admin/waiting-list'),
    adminAnnouncement: (payload) =>
      request('/api/admin/announcements', { method: 'POST', body: JSON.stringify(payload) }),
  };
})();
