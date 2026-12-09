const BASE_URL = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = Array.isArray(data.detail)
          ? data.detail.map((d) => d.msg || JSON.stringify(d)).join('; ')
          : data.detail;
      }
    } catch {
      const txt = await res.text().catch(() => '');
      if (txt) message = txt;
    }
    throw new Error(message);
  }

  return res.json();
}

export const api = {
  health: () => request('/health'),

  // Dashboard
  getDashboardSummary: (eventId) =>
    request(`/dashboard/summary${eventId ? `?event_id=${eventId}` : ''}`),

  // Events & Data Management
  listEvents: () => request('/events'),
  getEvent: (id) => request(`/events/${id}`),
  createEvent: (payload) =>
    request('/events', { method: 'POST', body: JSON.stringify(payload) }),
  updateEvent: (id, payload) =>
    request(`/events/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteEvent: (id) => request(`/events/${id}`, { method: 'DELETE' }),
  addCrowdRecord: (eventId, payload) =>
    request(`/events/${eventId}/records`, { method: 'POST', body: JSON.stringify(payload) }),
  updateCrowdRecord: (recordId, payload) =>
    request(`/records/${recordId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCrowdRecord: (recordId) =>
    request(`/records/${recordId}`, { method: 'DELETE' }),
  uploadEventCsv: (formData) =>
    request('/events/upload-csv', { method: 'POST', body: formData }),
  getEventCsvUrl: (eventId) => `${BASE_URL}/events/${eventId}/csv`,

  // Module 1: Crowd-Flow Prediction
  runPrediction: (payload) =>
    request('/predictions/run', { method: 'POST', body: JSON.stringify(payload) }),
  parsePredictionCsv: (formData) =>
    request('/predictions/parse-csv', { method: 'POST', body: formData }),
  getPredictionHistory: (limit = 15) => request(`/predictions/history?limit=${limit}`),
  getPredictionById: (id) => request(`/predictions/${id}`),
  getPredictionCsvUrl: (id) => `${BASE_URL}/predictions/${id}/csv`,

  // Module 2: Congestion-Risk Assessment
  assessRisk: (payload) =>
    request('/risk/assess', { method: 'POST', body: JSON.stringify(payload) }),
  getRiskHistory: (limit = 15) => request(`/risk/history?limit=${limit}`),

  // Module 3: Comparative Analysis
  runComparative: (payload) =>
    request('/comparative/analyze', { method: 'POST', body: JSON.stringify(payload) }),
  getComparativeHistory: (limit = 15) => request(`/comparative/history?limit=${limit}`),

  // Reports & Analytics
  getEventReport: (eventId) => request(`/reports/event/${eventId}`),
  getEventPdfUrl: (eventId) => `${BASE_URL}/reports/event/${eventId}/pdf`,
  getEventAnalyticsCsvUrl: (eventId) => `${BASE_URL}/reports/event/${eventId}/csv`,

  // Settings
  getSettings: () => request('/settings'),
  updateSettings: (settings) =>
    request('/settings', { method: 'PUT', body: JSON.stringify({ settings }) }),
  resetDemoData: () => request('/demo/reset', { method: 'POST' }),
};
