import { create } from 'zustand';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';

export const useErpStore = create((set, get) => ({
    suppliers: [],
    suppliersLoaded: false,
    catalogProducts: [],
    catalogLoaded: false,
    dashboard: null,
    dashboardLoading: false,
    dashboardError: null,
    pendingApprovalsCount: 0,

    async fetchSuppliers(force = false) {
        if (get().suppliersLoaded && !force)
            return get().suppliers;
        const suppliers = await erpApi.listSuppliers();
        set({ suppliers, suppliersLoaded: true });
        return suppliers;
    },

    async fetchCatalogProducts(force = false) {
        if (get().catalogLoaded && !force)
            return get().catalogProducts;
        const res = await erpApi.listProducts({
            page: 1,
            limit: 100,
            sortBy: 'name',
            order: 'asc',
        });
        set({ catalogProducts: res.items, catalogLoaded: true });
        return res.items;
    },

    async fetchDashboard(force = false) {
        if (get().dashboard && !force)
            return;
        set({ dashboardLoading: true, dashboardError: null });
        try {
            const dashboard = await erpApi.getDashboardKpis();
            set({ dashboard, dashboardLoading: false });
        }
        catch (err) {
            set({ dashboardError: extractErrorMessage(err), dashboardLoading: false });
        }
    },

    invalidateDashboard() {
        set({ dashboard: null, catalogLoaded: false });
    },

    async fetchPendingApprovals() {
        try {
            const users = await erpApi.listUsers();
            const count = users.filter((u) => u.approvalStatus === 'PENDING').length;
            set({ pendingApprovalsCount: count });
            return count;
        }
        catch {
            return 0;
        }
    },
}));
