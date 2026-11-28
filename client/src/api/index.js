import { http } from './http.js';

// Every backend endpoint as a plain function - like a Retrofit service interface.
// Screens import from here and never build URLs themselves.

export const menuItemsApi = {
  list: (query) => http.get('/menu-items', query),
  create: (item) => http.post('/menu-items', item),
  update: (id, changes) => http.patch(`/menu-items/${id}`, changes),
  remove: (id) => http.delete(`/menu-items/${id}`),
};

export const outletsApi = {
  list: () => http.get('/outlets'),
  get: (id) => http.get(`/outlets/${id}`),
  create: (outlet) => http.post('/outlets', outlet),
  update: (id, changes) => http.patch(`/outlets/${id}`, changes),

  // the outlet's menu (assigned items, outlet price, stock)
  menu: (id, includeUnavailable = false) =>
    http.get(`/outlets/${id}/menu`, { includeUnavailable }),
  assign: (id, body) => http.post(`/outlets/${id}/menu-items`, body),
  updateAssignment: (id, menuItemId, changes) =>
    http.patch(`/outlets/${id}/menu-items/${menuItemId}`, changes),
  unassign: (id, menuItemId) => http.delete(`/outlets/${id}/menu-items/${menuItemId}`),
};

export const inventoryApi = {
  list: (outletId, lowStock) => http.get(`/outlets/${outletId}/inventory`, { lowStock }),
  set: (outletId, menuItemId, quantity) =>
    http.put(`/outlets/${outletId}/inventory/${menuItemId}`, { quantity }),
  adjust: (outletId, menuItemId, delta) =>
    http.post(`/outlets/${outletId}/inventory/${menuItemId}/adjust`, { delta }),
};

export const salesApi = {
  create: (outletId, items) => http.post(`/outlets/${outletId}/sales`, { items }),
  list: (outletId, query) => http.get(`/outlets/${outletId}/sales`, query),
  get: (outletId, saleId) => http.get(`/outlets/${outletId}/sales/${saleId}`),
};

export const reportsApi = {
  revenue: (query) => http.get('/reports/revenue', query),
  topItems: (query) => http.get('/reports/top-items', query),
};
