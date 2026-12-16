import {
  DashboardKpis,
  ForecastResponse,
  MovementType,
  PaginationMeta,
  PriceHistoryPoint,
  PriceSourceType,
  Product,
  Role,
  Supplier,
  User,
  VendorQuote,
} from '../types/erp';
import { apiClient } from './client';

export const erpApi = {
  // Health
  async getHealth() {
    const res = await apiClient.get('/health');
    return res.data.data as {
      status: 'ok' | 'degraded';
      timestamp: string;
      uptimeSeconds?: number;
      services: {
        database: 'up' | 'down';
        databaseEngine?: string;
        mlService: 'up' | 'down';
        mlArtifacts: number;
        registeredModels?: number;
      };
    };
  },

  // Auth
  async login(email: string, password: string) {
    const res = await apiClient.post('/auth/login', { email, password });
    return res.data.data as {
      user: User;
      tokens: { accessToken: string; refreshToken: string };
    };
  },

  async register(name: string, email: string, password: string, role: Role = 'VIEWER') {
    const res = await apiClient.post('/auth/register', { name, email, password, role });
    return res.data.data as {
      user: User;
      verificationRequired: boolean;
      emailSent: boolean;
      message: string;
    };
  },

  async verifyEmail(token: string) {
    const res = await apiClient.post('/auth/verify-email', { token });
    return res.data.data as { verified: boolean; email: string; message: string };
  },

  async resendVerification(email: string) {
    const res = await apiClient.post('/auth/resend-verification', { email });
    return res.data.data as { sent: boolean; message: string };
  },

  async logout() {
    const res = await apiClient.post('/auth/logout');
    return res.data.data as { loggedOut: boolean };
  },

  async changePassword(currentPassword: string, newPassword: string) {
    const res = await apiClient.post('/auth/change-password', {
      currentPassword,
      newPassword,
    });
    return res.data.data as { updated: boolean };
  },

  async me() {
    const res = await apiClient.get('/auth/me');
    return res.data.data as User;
  },

  async updateProfile(payload: {
    name: string;
    phone?: string;
    dob?: string;
    address?: {
      street?: string;
      area?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      country?: string;
    };
  }) {
    const res = await apiClient.patch('/auth/me', payload);
    return res.data.data as User;
  },

  async deleteAccount(confirmText: 'DELETE') {
    const res = await apiClient.delete('/auth/me', { data: { confirmText } });
    return res.data.data as { deleted: boolean };
  },

  async listUsers() {
    const res = await apiClient.get('/auth/users');
    return res.data.data as Array<User & { createdAt: string }>;
  },

  async updateUserRole(id: string, role: Role, isActive?: boolean) {
    const res = await apiClient.patch(`/auth/users/${id}/role`, { role, isActive });
    return res.data.data as User;
  },

  // Suppliers
  async listSuppliers() {
    const res = await apiClient.get('/suppliers');
    return res.data.data as Supplier[];
  },

  async createSupplier(payload: {
    name: string;
    contactEmail: string;
    phone: string;
    region: string;
    reliabilityScore?: number;
  }) {
    const res = await apiClient.post('/suppliers', payload);
    return res.data.data as Supplier;
  },

  async updateSupplier(id: string, payload: Partial<Omit<Supplier, 'id'>>) {
    const res = await apiClient.patch(`/suppliers/${id}`, payload);
    return res.data.data as Supplier;
  },

  async deleteSupplier(id: string) {
    const res = await apiClient.delete(`/suppliers/${id}`);
    return res.data.data;
  },

  // Products
  async listProducts(params: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    status?: string;
    sortBy?: string;
    order?: 'asc' | 'desc';
  }) {
    const res = await apiClient.get('/products', { params });
    return res.data.data as {
      items: Product[];
      categories: string[];
      meta: PaginationMeta;
    };
  },

  async createProduct(payload: {
    sku: string;
    name: string;
    category: string;
    unit: string;
    reorderLevel: number;
    targetSafetyStock: number;
  }) {
    const res = await apiClient.post('/products', payload);
    return res.data.data;
  },

  async updateProduct(
    id: string,
    payload: Partial<{
      sku: string;
      name: string;
      category: string;
      unit: string;
      reorderLevel: number;
      targetSafetyStock: number;
    }>
  ) {
    const res = await apiClient.patch(`/products/${id}`, payload);
    return res.data.data;
  },

  async deleteProduct(id: string) {
    const res = await apiClient.delete(`/products/${id}`);
    return res.data.data;
  },

  // Inventory
  async getInventoryOverview() {
    const res = await apiClient.get('/inventory/overview');
    return res.data.data;
  },

  async recordMovement(payload: {
    productId: string;
    supplierId: string;
    movementType: MovementType;
    quantity: number;
    unitCost?: number;
    reason: string;
  }) {
    const res = await apiClient.post('/inventory/movements', payload);
    return res.data.data;
  },

  async getProductMovements(productId: string, page = 1, limit = 15) {
    const res = await apiClient.get(`/inventory/${productId}/movements`, {
      params: { page, limit },
    });
    return res.data.data;
  },

  async updateReservation(payload: {
    productId: string;
    supplierId: string;
    action: 'RESERVE' | 'RELEASE';
    quantity: number;
    reason?: string;
  }) {
    const res = await apiClient.post('/inventory/reservations', payload);
    return res.data.data;
  },

  async bulkIngestPrices(
    entries: Array<{
      productId: string;
      supplierId?: string | null;
      price: number;
      currency?: string;
      sourceType?: PriceSourceType;
      recordedAt?: string;
    }>
  ) {
    const res = await apiClient.post('/prices/bulk', { entries });
    return res.data.data as { insertedCount: number };
  },

  async listAuditLogs(params: {
    page?: number;
    limit?: number;
    action?: string;
    entityType?: string;
  }) {
    const res = await apiClient.get('/audit-logs', { params });
    return res.data.data;
  },

  // Prices
  async logPrice(payload: {
    productId: string;
    supplierId?: string | null;
    price: number;
    currency?: string;
    sourceType: PriceSourceType;
    recordedAt?: string;
  }) {
    const res = await apiClient.post('/prices', payload);
    return res.data.data;
  },

  async getPriceHistory(productId: string, days = 90, supplierId?: string) {
    const res = await apiClient.get(`/prices/${productId}/history`, {
      params: { days, ...(supplierId ? { supplierId } : {}) },
    });
    return res.data.data as {
      product: { id: string; sku: string; name: string; category: string; unit: string };
      analytics: {
        count: number;
        currentPrice: number | null;
        minPrice: number | null;
        maxPrice: number | null;
        avgPrice: number | null;
        periodChangePct: number;
      };
      history: PriceHistoryPoint[];
    };
  },

  async getVendorComparison(productId: string) {
    const res = await apiClient.get(`/prices/${productId}/vendors`);
    return res.data.data as {
      product: { id: string; sku: string; name: string; category: string; unit: string };
      summary: {
        vendorCount: number;
        lowestPrice: number | null;
        highestPrice: number | null;
        spreadAmount: number;
        bestVendorId: string | null;
      };
      vendors: VendorQuote[];
    };
  },

  // Forecasts
  async listRegisteredModels() {
    const res = await apiClient.get('/forecasts/models');
    return res.data.data;
  },

  async trainModels(productId?: string) {
    const res = await apiClient.post('/forecasts/train', productId ? { productId } : {});
    return res.data.data;
  },

  async generateForecast(productId: string, horizonDays = 14) {
    const res = await apiClient.post(`/forecasts/${productId}/generate`, { horizonDays });
    return res.data.data as ForecastResponse;
  },

  async getLatestForecast(productId: string, horizonDays = 14) {
    const res = await apiClient.get(`/forecasts/${productId}/latest`, {
      params: { horizonDays },
    });
    return res.data.data as ForecastResponse;
  },

  // Dashboard
  async getDashboardKpis() {
    const res = await apiClient.get('/dashboard/kpis');
    return res.data.data as DashboardKpis;
  },

  // Reports
  async downloadCsv(type: 'inventory' | 'forecasts') {
    const res = await apiClient.get(`/reports/${type}.csv`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${type}-report.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
