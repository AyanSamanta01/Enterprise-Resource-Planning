import { create } from 'zustand';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { playNotificationSound } from '../utils/notificationSound';

export const useErpStore = create((set, get) => ({
    suppliers: [],
    suppliersLoaded: false,
    catalogProducts: [],
    catalogLoaded: false,
    dashboard: null,
    dashboardLoading: false,
    dashboardError: null,
    pendingApprovalsCount: 0,
    notifications: [],
    unreadNotificationsCount: 0,
    notificationsLoading: false,
    _notificationsInitialized: false,
    _knownNotificationIds: [],
    lastRealtimeAlertAt: 0,
    priceAlerts: [],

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

    async fetchNotifications() {
        set({ notificationsLoading: true });
        try {
            const res = await erpApi.listNotifications({ limit: 40 });
            const items = res.items ?? [];
            const prevInitialized = get()._notificationsInitialized;
            const prevKnown = new Set(get()._knownNotificationIds);
            const brandNewUnread = prevInitialized
                ? items.filter((n) => !n.isRead && !prevKnown.has(n.id))
                : [];

            set({
                notifications: items,
                unreadNotificationsCount: res.unreadCount ?? 0,
                notificationsLoading: false,
                _notificationsInitialized: true,
                _knownNotificationIds: items.map((n) => n.id),
            });

            if (brandNewUnread.length > 0) {
                playNotificationSound(brandNewUnread[0].type);
            }
            return res;
        }
        catch {
            set({ notificationsLoading: false });
            return { items: [], unreadCount: 0 };
        }
    },

    receiveRealtimeNotification(notif) {
        if (!notif || !notif.id)
            return false;
        const state = get();
        const alreadyKnown = state._knownNotificationIds.includes(notif.id) ||
            state.notifications.some((n) => n.id === notif.id);
        if (alreadyKnown)
            return false;

        const nextNotifications = [notif, ...state.notifications].slice(0, 60);
        const nextKnown = [notif.id, ...state._knownNotificationIds].slice(0, 120);
        const nextUnread = notif.isRead
            ? state.unreadNotificationsCount
            : state.unreadNotificationsCount + 1;
        const matchedAlertId = notif.metadata?.alertId;
        const nextAlerts = matchedAlertId
            ? state.priceAlerts.map((a) => (a.id === matchedAlertId
                ? {
                    ...a,
                    lastTriggeredAt: notif.createdAt ?? new Date().toISOString(),
                    lastTriggeredPrice: notif.metadata?.triggeredPrice ?? a.lastTriggeredPrice,
                }
                : a))
            : state.priceAlerts;

        set({
            notifications: nextNotifications,
            unreadNotificationsCount: nextUnread,
            _notificationsInitialized: true,
            _knownNotificationIds: nextKnown,
            lastRealtimeAlertAt: Date.now(),
            priceAlerts: nextAlerts,
        });

        playNotificationSound(notif.type);
        return true;
    },

    async markNotificationRead(id) {
        try {
            const updated = await erpApi.markNotificationRead(id);
            set((state) => {
                const nextItems = state.notifications.map((n) => (n.id === id ? updated : n));
                const nextUnread = nextItems.filter((n) => !n.isRead).length;
                return {
                    notifications: nextItems,
                    unreadNotificationsCount: nextUnread,
                };
            });
        }
        catch {
            // silent UI guard
        }
    },

    async markAllNotificationsRead() {
        try {
            await erpApi.markAllNotificationsRead();
            set((state) => ({
                notifications: state.notifications.map((n) => ({ ...n, isRead: true })),
                unreadNotificationsCount: 0,
            }));
        }
        catch {
            // silent UI guard
        }
    },

    async deleteNotification(id) {
        try {
            await erpApi.deleteNotification(id);
            set((state) => {
                const nextItems = state.notifications.filter((n) => n.id !== id);
                const nextUnread = nextItems.filter((n) => !n.isRead).length;
                return {
                    notifications: nextItems,
                    unreadNotificationsCount: nextUnread,
                };
            });
        }
        catch {
            // silent UI guard
        }
    },

    async fetchPriceAlerts(productId) {
        try {
            const alerts = await erpApi.listPriceAlerts(productId);
            set({ priceAlerts: alerts });
            return alerts;
        }
        catch {
            return [];
        }
    },
}));
