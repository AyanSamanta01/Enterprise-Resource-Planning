import { Router } from 'express';
import { authenticate, authenticateStream } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { notificationsController } from './notifications.controller.js';
import {
    createPriceAlertSchema,
    listNotificationsSchema,
    listPriceAlertsSchema,
    notificationIdParamSchema,
    priceAlertIdParamSchema,
    updatePriceAlertSchema,
} from './notifications.schema.js';

const router = Router();

// Real-time Server-Sent Events stream (accepts Bearer header or ?token=)
router.get('/stream', authenticateStream, notificationsController.stream);

router.use(authenticate);

// User Notifications Inbox
router.get('/', validate(listNotificationsSchema), notificationsController.listNotifications);
router.patch('/read-all', notificationsController.markAllAsRead);
router.patch('/:id/read', validate(notificationIdParamSchema), notificationsController.markAsRead);

// User-Configured Price Alerts (Target Rate & Lowest Rate)
router.get('/alerts', validate(listPriceAlertsSchema), notificationsController.listAlerts);
router.post('/alerts', validate(createPriceAlertSchema), notificationsController.createAlert);
router.patch('/alerts/:id', validate(updatePriceAlertSchema), notificationsController.updateAlert);
router.delete('/alerts/:id', validate(priceAlertIdParamSchema), notificationsController.deleteAlert);

router.delete('/:id', validate(notificationIdParamSchema), notificationsController.deleteNotification);

export const notificationsRoutes = router;
