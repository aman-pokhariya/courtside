// Calls the dashboard makes. The browser sends the login cookie automatically,
// because every request goes to the same website.
import { api } from './client.js';

export const authApi = {
  // Answers { admin } when you're logged in, or { twoFactorRequired: true } when a code is needed next (Part 18).
  login: (credentials) => api.post('/auth/login', credentials).then((res) => res.data),
  verifyTwoFactor: (code) => api.post('/auth/2fa', { code }).then((res) => res.data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me').then((res) => res.data.admin),
};

export const adminApi = {
  stats: () => api.get('/admin/stats').then((res) => res.data),

  getProfile: () => api.get('/admin/profile').then((res) => res.data),
  updateProfile: (data) => api.put('/admin/profile', data).then((res) => res.data),

  // The same calls work for projects, skills, experiences, educations, certificates and posts.
  list: (resource) => api.get(`/admin/${resource}`).then((res) => res.data),
  get: (resource, id) => api.get(`/admin/${resource}/${id}`).then((res) => res.data),
  create: (resource, data) => api.post(`/admin/${resource}`, data).then((res) => res.data),
  update: (resource, id, data) => api.put(`/admin/${resource}/${id}`, data).then((res) => res.data),
  remove: (resource, id) => api.delete(`/admin/${resource}/${id}`),
  // Part 12: saves a new drag-and-drop order. ids is every item's id, in the new order.
  reorder: (resource, ids) => api.put(`/admin/${resource}/reorder`, { ids }).then((res) => res.data),

  // Files travel as multipart/form-data. Axios sets that header when it sees FormData.
  upload: (file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/admin/upload', form, { timeout: 120_000 }).then((res) => res.data);
  },

  // Part 18: two-factor login
  security: () => api.get('/admin/security').then((res) => res.data),
  startTwoFactor: () => api.post('/admin/security/2fa/setup').then((res) => res.data),
  enableTwoFactor: (code) => api.post('/admin/security/2fa/enable', { code }).then((res) => res.data),
  disableTwoFactor: (password) => api.post('/admin/security/2fa/disable', { password }).then((res) => res.data),
  newRecoveryCodes: (password) => api.post('/admin/security/recovery-codes', { password }).then((res) => res.data),
};
