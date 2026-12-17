import cron from 'node-cron';
import { logger } from '../config/logger.js';
import { mlClient } from '../config/mlClient.js';
import { AuditLogModel } from '../models/AuditLog.js';
import { InventoryItemModel } from '../models/InventoryItem.js';
import { ProductModel } from '../models/Product.js';
import { UserModel } from '../models/User.js';
import { NotificationType } from '../constants/enums.js';
import { forecastsService } from '../modules/forecasts/forecasts.service.js';
import { notificationsService } from '../modules/notifications/notifications.service.js';
import { computeAvailabilityStatus } from '../utils/availability.js';

export function startScheduledJobs() {
    // Check low-stock products every 6 hours and log summary
    cron.schedule('0 */6 * * *', async () => {
        try {
            const [products, items] = await Promise.all([
                ProductModel.find().lean(),
                InventoryItemModel.find().lean(),
            ]);

            const qtyByProduct = new Map();
            for (const item of items) {
                const pid = String(item.productId);
                qtyByProduct.set(pid, (qtyByProduct.get(pid) ?? 0) + item.availableQty);
            }

            const alerts = products
                .map((p) => {
                const totalQty = qtyByProduct.get(String(p._id)) ?? 0;
                return {
                    sku: p.sku,
                    name: p.name,
                    availableQty: totalQty,
                    status: computeAvailabilityStatus(totalQty, p.reorderLevel),
                };
            })
                .filter((item) => item.status !== 'IN_STOCK');

            if (alerts.length > 0) {
                logger.warn('Scheduled low-stock check detected alerts', {
                    count: alerts.length,
                    skus: alerts.map((a) => a.sku),
                });
                await AuditLogModel.create({
                    userId: null,
                    action: 'SCHEDULED_LOW_STOCK_SCAN',
                    entityType: 'InventoryItem',
                    entityId: 'SYSTEM_CRON',
                    metadataJson: { alertCount: alerts.length, alerts },
                });

                const managersAndAdmins = await UserModel.find({
                    role: { $in: ['ADMIN', 'MANAGER'] },
                    isActive: true,
                    approvalStatus: 'APPROVED',
                }).select('_id').lean();

                await Promise.all(managersAndAdmins.map((u) => notificationsService.createUserNotification({
                    userId: String(u._id),
                    type: NotificationType.LOW_STOCK_ALERT,
                    title: `${alerts.length} Low/Out-of-Stock SKU${alerts.length > 1 ? 's' : ''}`,
                    message: `Scheduled inventory scan flagged ${alerts.slice(0, 3).map((a) => `${a.name} (${a.availableQty})`).join(', ')}${alerts.length > 3 ? ` +${alerts.length - 3} more` : ''}.`,
                    severity: 'warning',
                    link: '/products',
                    metadata: { alertCount: alerts.length },
                }).catch(() => {})));
            }
        }
        catch (err) {
            logger.error('Scheduled low-stock scan failed', {
                error: err instanceof Error ? err.message : String(err),
            });
        }
    });

    // Weekly ML model retraining on Sunday at 02:00 AM
    cron.schedule('0 2 * * 0', async () => {
        try {
            await mlClient.health();
            await forecastsService.trainModels();
            logger.info('Scheduled weekly ML retraining completed');
        }
        catch (err) {
            logger.warn('Scheduled ML retraining skipped or failed', {
                error: err instanceof Error ? err.message : String(err),
            });
        }
    });

    logger.info('Background cron jobs initialized');
}
