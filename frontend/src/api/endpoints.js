import { apiClient } from './client';

export const erpApi = {
    // Health
    async getHealth() {
        const res = await apiClient.get('/health');
        return res.data.data;
    },

    // Auth
    async login(email, password) {
        const res = await apiClient.post('/auth/login', { email, password });
        return res.data.data;
    },

    async register(name, email, password, role = 'VIEWER') {
        const res = await apiClient.post('/auth/register', { name, email, password, role });
        return res.data.data;
    },

    async verifyEmail(token) {
        const res = await apiClient.post('/auth/verify-email', { token });
        return res.data.data;
    },

    async resendVerification(email) {
        const res = await apiClient.post('/auth/resend-verification', { email });
        return res.data.data;
    },

    async logout() {
        const res = await apiClient.post('/auth/logout');
        return res.data.data;
    },

    async changePassword(currentPassword, newPassword) {
        const res = await apiClient.post('/auth/change-password', {
            currentPassword,
            newPassword,
        });
        return res.data.data;
    },

    async me() {
        const res = await apiClient.get('/auth/me');
        return res.data.data;
    },

    async updateProfile(payload) {
        const res = await apiClient.patch('/auth/me', payload);
        return res.data.data;
    },

    async deleteAccount(confirmText) {
        const res = await apiClient.delete('/auth/me', { data: { confirmText } });
        return res.data.data;
    },

    async listUsers() {
        const res = await apiClient.get('/auth/users');
        return res.data.data;
    },

    async updateUserRole(id, role, isActive) {
        const res = await apiClient.patch(`/auth/users/${id}/role`, { role, isActive });
        return res.data.data;
    },

    async approveUserApplication(id) {
        const res = await apiClient.post(`/auth/users/${id}/approve`);
        return res.data.data;
    },

    async rejectUserApplication(id) {
        const res = await apiClient.post(`/auth/users/${id}/reject`);
        return res.data.data;
    },

    async reopenUserApplication(id) {
        const res = await apiClient.post(`/auth/users/${id}/reopen`);
        return res.data.data;
    },

    // Suppliers
    async listSuppliers() {
        const res = await apiClient.get('/suppliers');
        return res.data.data;
    },

    async createSupplier(payload) {
        const res = await apiClient.post('/suppliers', payload);
        return res.data.data;
    },

    async updateSupplier(id, payload) {
        const res = await apiClient.patch(`/suppliers/${id}`, payload);
        return res.data.data;
    },

    async deleteSupplier(id) {
        const res = await apiClient.delete(`/suppliers/${id}`);
        return res.data.data;
    },

    // Products
    async listProducts(params) {
        const res = await apiClient.get('/products', { params });
        return res.data.data;
    },

    async createProduct(payload) {
        const res = await apiClient.post('/products', payload);
        return res.data.data;
    },

    async updateProduct(id, payload) {
        const res = await apiClient.patch(`/products/${id}`, payload);
        return res.data.data;
    },

    async deleteProduct(id) {
        const res = await apiClient.delete(`/products/${id}`);
        return res.data.data;
    },

    // Inventory
    async getInventoryOverview() {
        const res = await apiClient.get('/inventory/overview');
        return res.data.data;
    },

    async recordMovement(payload) {
        const res = await apiClient.post('/inventory/movements', payload);
        return res.data.data;
    },

    async getProductMovements(productId, page = 1, limit = 15) {
        const res = await apiClient.get(`/inventory/${productId}/movements`, {
            params: { page, limit },
        });
        return res.data.data;
    },

    async updateReservation(payload) {
        const res = await apiClient.post('/inventory/reservations', payload);
        return res.data.data;
    },

    async bulkIngestPrices(entries) {
        const res = await apiClient.post('/prices/bulk', { entries });
        return res.data.data;
    },

    async listAuditLogs(params) {
        const res = await apiClient.get('/audit-logs', { params });
        return res.data.data;
    },

    // Prices
    async logPrice(payload) {
        const res = await apiClient.post('/prices', payload);
        return res.data.data;
    },

    async getPriceHistory(productId, days = 90, supplierId) {
        const res = await apiClient.get(`/prices/${productId}/history`, {
            params: { days, ...(supplierId ? { supplierId } : {}) },
        });
        return res.data.data;
    },

    async getVendorComparison(productId) {
        const res = await apiClient.get(`/prices/${productId}/vendors`);
        return res.data.data;
    },

    // Forecasts
    async listRegisteredModels() {
        const res = await apiClient.get('/forecasts/models');
        return res.data.data;
    },

    async trainModels(productId) {
        const res = await apiClient.post('/forecasts/train', productId ? { productId } : {});
        return res.data.data;
    },

    async generateForecast(productId, horizonDays = 14) {
        const res = await apiClient.post(`/forecasts/${productId}/generate`, { horizonDays });
        return res.data.data;
    },

    async getLatestForecast(productId, horizonDays = 14) {
        const res = await apiClient.get(`/forecasts/${productId}/latest`, {
            params: { horizonDays },
        });
        return res.data.data;
    },

    async getForecastAccuracy(productId, horizonDays = 14) {
        const res = await apiClient.get(`/forecasts/${productId}/accuracy`, {
            params: { horizonDays },
        });
        return res.data.data;
    },

    // Purchase Orders
    async listPurchaseOrders(params) {
        const res = await apiClient.get('/purchase-orders', { params });
        return res.data.data;
    },

    async createPurchaseOrder(payload) {
        const res = await apiClient.post('/purchase-orders', payload);
        return res.data.data;
    },

    async approvePurchaseOrder(id) {
        const res = await apiClient.post(`/purchase-orders/${id}/approve`);
        return res.data.data;
    },

    async receivePurchaseOrder(id) {
        const res = await apiClient.post(`/purchase-orders/${id}/receive`);
        return res.data.data;
    },

    async cancelPurchaseOrder(id) {
        const res = await apiClient.post(`/purchase-orders/${id}/cancel`);
        return res.data.data;
    },

    // Dashboard & Audit
    async getDashboardKpis() {
        const res = await apiClient.get('/dashboard/kpis');
        return res.data.data;
    },

    async getAuditLogs(params) {
        const res = await apiClient.get('/audit-logs', { params });
        return res.data.data;
    },

    async downloadAuditLogsCsv(params, filename = 'audit-logs.csv') {
        const res = await apiClient.get('/audit-logs/export.csv', {
            params,
            responseType: 'blob',
        });
        triggerCsvDownload(res.data, filename);
    },

    // Reports
    async downloadCsv(type) {
        const res = await apiClient.get(`/reports/${type}.csv`, { responseType: 'blob' });
        triggerCsvDownload(res.data, `${type}-report.csv`);
    },

    // Notifications & Price Alerts
    async listNotifications(params = {}) {
        const res = await apiClient.get('/notifications', { params });
        return res.data.data;
    },

    async markNotificationRead(id) {
        const res = await apiClient.patch(`/notifications/${id}/read`);
        return res.data.data;
    },

    async markAllNotificationsRead() {
        const res = await apiClient.patch('/notifications/read-all');
        return res.data.data;
    },

    async deleteNotification(id) {
        const res = await apiClient.delete(`/notifications/${id}`);
        return res.data.data;
    },

    async listPriceAlerts(productId) {
        const res = await apiClient.get('/notifications/alerts', {
            params: productId ? { productId } : undefined,
        });
        return res.data.data;
    },

    async createPriceAlert(payload) {
        const res = await apiClient.post('/notifications/alerts', payload);
        return res.data.data;
    },

    async updatePriceAlert(id, payload) {
        const res = await apiClient.patch(`/notifications/alerts/${id}`, payload);
        return res.data.data;
    },

    async deletePriceAlert(id) {
        const res = await apiClient.delete(`/notifications/alerts/${id}`);
        return res.data.data;
    },
};

function triggerCsvDownload(blobData, filename) {
    const url = window.URL.createObjectURL(new Blob([blobData], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
}
