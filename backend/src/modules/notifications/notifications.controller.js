import { asyncHandler } from '../../utils/asyncHandler.js';
import { notificationBroker } from './notificationBroker.js';
import { notificationsService } from './notifications.service.js';

export const notificationsController = {
    stream: asyncHandler(async (req, res) => {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();

        const detach = notificationBroker.addClient(req.user.id, res);
        req.on('close', () => {
            detach();
        });
    }),

    listNotifications: asyncHandler(async (req, res) => {
        const data = await notificationsService.listMyNotifications(req.user.id, req.query);
        res.json({ success: true, data });
    }),

    markAsRead: asyncHandler(async (req, res) => {
        const data = await notificationsService.markAsRead(String(req.params.id), req.user.id);
        res.json({ success: true, data });
    }),

    markAllAsRead: asyncHandler(async (req, res) => {
        const data = await notificationsService.markAllAsRead(req.user.id);
        res.json({ success: true, data });
    }),

    deleteNotification: asyncHandler(async (req, res) => {
        const data = await notificationsService.deleteNotification(String(req.params.id), req.user.id);
        res.json({ success: true, data });
    }),

    listAlerts: asyncHandler(async (req, res) => {
        const data = await notificationsService.listMyPriceAlerts(
            req.user.id,
            req.query.productId ? String(req.query.productId) : undefined
        );
        res.json({ success: true, data });
    }),

    createAlert: asyncHandler(async (req, res) => {
        const data = await notificationsService.createPriceAlert(req.body, req.user.id);
        res.status(201).json({ success: true, data });
    }),

    updateAlert: asyncHandler(async (req, res) => {
        const data = await notificationsService.updatePriceAlert(String(req.params.id), req.body, req.user.id);
        res.json({ success: true, data });
    }),

    deleteAlert: asyncHandler(async (req, res) => {
        const data = await notificationsService.deletePriceAlert(String(req.params.id), req.user.id);
        res.json({ success: true, data });
    }),
};
