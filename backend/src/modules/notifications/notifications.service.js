import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { sendPriceAlertEmail } from '../../config/mailer.js';
import {
    NotificationType,
    PriceAlertDirection,
    PriceAlertType,
} from '../../constants/enums.js';
import { AuditLogModel } from '../../models/AuditLog.js';
import { NotificationModel } from '../../models/Notification.js';
import { PriceAlertModel } from '../../models/PriceAlert.js';
import { PriceHistoryModel } from '../../models/PriceHistory.js';
import { ProductModel } from '../../models/Product.js';
import { SupplierModel } from '../../models/Supplier.js';
import { UserModel } from '../../models/User.js';
import { ApiError } from '../../utils/ApiError.js';
import { notificationBroker } from './notificationBroker.js';

const DEFAULT_COOLDOWN_MS = 12 * 60 * 60 * 1000;

function formatNotification(doc) {
    return {
        id: String(doc._id),
        userId: String(doc.userId),
        type: doc.type,
        title: doc.title,
        message: doc.message,
        severity: doc.severity,
        isRead: doc.isRead,
        readAt: doc.readAt,
        link: doc.link ?? null,
        metadata: doc.metadataJson ?? {},
        createdAt: doc.createdAt,
    };
}

function formatAlert(doc) {
    const prod = doc.productId && typeof doc.productId === 'object' ? doc.productId : null;
    const sup = doc.supplierId && typeof doc.supplierId === 'object' ? doc.supplierId : null;
    return {
        id: String(doc._id),
        userId: String(doc.userId),
        productId: String(prod?._id ?? doc.productId),
        supplierId: sup ? String(sup._id) : (doc.supplierId ? String(doc.supplierId) : null),
        product: prod ? { id: String(prod._id), sku: prod.sku, name: prod.name, unit: prod.unit } : null,
        supplier: sup ? { id: String(sup._id), name: sup.name, region: sup.region } : null,
        alertType: doc.alertType,
        direction: doc.direction,
        targetPrice: doc.targetPrice ?? null,
        isActive: doc.isActive,
        notifyEmail: doc.notifyEmail,
        lastTriggeredAt: doc.lastTriggeredAt ?? null,
        lastTriggeredPrice: doc.lastTriggeredPrice ?? null,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
}

function shouldSkipForCooldown(alert, currentPrice) {
    if (!alert.lastTriggeredAt || alert.lastTriggeredPrice === null || alert.lastTriggeredPrice === undefined) {
        return false;
    }
    const elapsed = Date.now() - new Date(alert.lastTriggeredAt).getTime();
    if (elapsed >= DEFAULT_COOLDOWN_MS) {
        return false;
    }
    // Re-notify immediately if price improved beyond previous trigger; skip duplicate pings at same/worse rate.
    if (alert.alertType === PriceAlertType.TARGET_PRICE && alert.direction === PriceAlertDirection.ABOVE) {
        return currentPrice <= alert.lastTriggeredPrice;
    }
    return currentPrice >= alert.lastTriggeredPrice;
}

function doesPriceMatchAlert(alert, price, previousLowest) {
    if (alert.alertType === PriceAlertType.TARGET_PRICE) {
        if (alert.targetPrice === null || alert.targetPrice === undefined)
            return false;
        return alert.direction === PriceAlertDirection.ABOVE
            ? price >= alert.targetPrice
            : price <= alert.targetPrice;
    }
    if (alert.alertType === PriceAlertType.LOWEST_RATE) {
        if (previousLowest === null || previousLowest === undefined)
            return true;
        return price <= previousLowest;
    }
    return false;
}

function buildAlertNotificationContent({ alert, product, supplierName, price, currency, previousLowest }) {
    const unitLabel = product?.unit ? `/${product.unit}` : '';
    const currSym = currency === 'INR' ? '₹' : `${currency} `;
    const scope = supplierName ? ` from ${supplierName}` : '';

    if (alert.alertType === PriceAlertType.LOWEST_RATE) {
        const prevText = previousLowest !== null && previousLowest !== undefined
            ? (price < previousLowest
                ? ` (beats prior low of ${currSym}${previousLowest.toLocaleString('en-IN')})`
                : ` (matches prior low of ${currSym}${previousLowest.toLocaleString('en-IN')})`)
            : '';
        return {
            type: NotificationType.LOWEST_PRICE_REACHED,
            severity: 'success',
            title: `Lowest Rate Reached: ${product?.name ?? 'Product'}`,
            message: `${product?.name ?? 'Tracked SKU'} (${product?.sku ?? ''}) dropped to ${currSym}${price.toLocaleString('en-IN')}${unitLabel}${scope}${prevText}.`,
        };
    }

    const isAbove = alert.direction === PriceAlertDirection.ABOVE;
    return {
        type: NotificationType.PRICE_TARGET_REACHED,
        severity: isAbove ? 'warning' : 'success',
        title: `Target Price Hit: ${product?.name ?? 'Product'}`,
        message: `${product?.name ?? 'Tracked SKU'} reached ${currSym}${price.toLocaleString('en-IN')}${unitLabel}${scope} — meeting your target (${isAbove ? '>=' : '<='} ${currSym}${Number(alert.targetPrice).toLocaleString('en-IN')}).`,
    };
}

export const notificationsService = {
    async listMyNotifications(userId, query) {
        const currentUser = await UserModel.findById(userId).select('role').lean();
        if (currentUser?.role === 'ADMIN') {
            const pendingUsers = await UserModel.find({ approvalStatus: 'PENDING' })
                .select('name email role createdAt')
                .lean();
            if (pendingUsers.length > 0) {
                const pendingIds = pendingUsers.map((u) => String(u._id));
                const existingNotifs = await NotificationModel.find({
                    userId,
                    type: NotificationType.ADMIN_ROLE_APPLICATION,
                    'metadataJson.applicantId': { $in: pendingIds },
                })
                    .select('metadataJson.applicantId')
                    .lean();
                const alreadyNotified = new Set(
                    existingNotifs.map((n) => String(n.metadataJson?.applicantId ?? ''))
                );
                const missing = pendingUsers.filter((u) => !alreadyNotified.has(String(u._id)));
                if (missing.length > 0) {
                    await NotificationModel.insertMany(missing.map((u) => ({
                        userId,
                        type: NotificationType.ADMIN_ROLE_APPLICATION,
                        title: `Role Approval Requested (${u.role})`,
                        message: `${u.name} (${u.email}) applied for ${u.role} access. Review in System & Audit.`,
                        severity: 'warning',
                        link: '/admin',
                        metadataJson: {
                            applicantId: String(u._id),
                            role: u.role,
                            email: u.email,
                        },
                    })));
                }
            }
        }

        const filter = { userId };
        if (query?.unreadOnly) {
            filter.isRead = false;
        }
        const limit = query?.limit ?? 30;

        const [items, unreadCount] = await Promise.all([
            NotificationModel.find(filter)
                .sort({ createdAt: -1 })
                .limit(limit)
                .lean(),
            NotificationModel.countDocuments({ userId, isRead: false }),
        ]);

        return {
            items: items.map(formatNotification),
            unreadCount,
        };
    },

    async markAsRead(notificationId, userId) {
        const updated = await NotificationModel.findOneAndUpdate(
            { _id: notificationId, userId },
            { $set: { isRead: true, readAt: new Date() } },
            { new: true }
        ).lean();

        if (!updated) {
            throw ApiError.notFound('Notification not found');
        }
        return formatNotification(updated);
    },

    async markAllAsRead(userId) {
        const res = await NotificationModel.updateMany(
            { userId, isRead: false },
            { $set: { isRead: true, readAt: new Date() } }
        );
        return { markedCount: res.modifiedCount ?? 0 };
    },

    async deleteNotification(notificationId, userId) {
        const deleted = await NotificationModel.findOneAndDelete({
            _id: notificationId,
            userId,
        }).lean();
        if (!deleted) {
            throw ApiError.notFound('Notification not found');
        }
        return { deleted: true, id: notificationId };
    },

    async createUserNotification({ userId, type, title, message, severity = 'info', link = null, metadata = {} }) {
        const created = await NotificationModel.create({
            userId,
            type,
            title,
            message,
            severity,
            link,
            metadataJson: metadata,
        });
        const formatted = formatNotification(created.toObject());
        notificationBroker.pushToUser(userId, formatted);
        return formatted;
    },

    async notifyAdmins({ type, title, message, severity = 'warning', link = '/admin', metadata = {} }) {
        const admins = await UserModel.find({ role: 'ADMIN', isActive: true, approvalStatus: 'APPROVED' })
            .select('_id')
            .lean();
        if (admins.length === 0)
            return [];
        const docs = await NotificationModel.insertMany(admins.map((admin) => ({
            userId: admin._id,
            type,
            title,
            message,
            severity,
            link,
            metadataJson: metadata,
        })));
        for (const d of docs) {
            notificationBroker.pushToUser(String(d.userId), formatNotification(d.toObject()));
        }
        return docs.map((d) => String(d._id));
    },

    async listMyPriceAlerts(userId, productId) {
        const filter = { userId };
        if (productId) {
            filter.productId = productId;
        }
        const alerts = await PriceAlertModel.find(filter)
            .sort({ createdAt: -1 })
            .populate('productId', 'sku name unit')
            .populate('supplierId', 'name region')
            .lean();
        return alerts.map(formatAlert);
    },

    async createPriceAlert(input, userId) {
        const product = await ProductModel.findById(input.productId).lean();
        if (!product) {
            throw ApiError.notFound('Product not found');
        }

        let supplier = null;
        if (input.supplierId) {
            supplier = await SupplierModel.findById(input.supplierId).lean();
            if (!supplier) {
                throw ApiError.notFound('Supplier not found');
            }
        }

        const direction = input.alertType === PriceAlertType.LOWEST_RATE
            ? PriceAlertDirection.BELOW
            : (input.direction ?? PriceAlertDirection.BELOW);
        const targetPrice = input.alertType === PriceAlertType.TARGET_PRICE
            ? Number(Number(input.targetPrice).toFixed(2))
            : null;

        const duplicate = await PriceAlertModel.findOne({
            userId,
            productId: input.productId,
            supplierId: input.supplierId ?? null,
            alertType: input.alertType,
            direction,
            targetPrice,
            isActive: true,
        }).lean();

        if (duplicate) {
            throw ApiError.conflict('You already have an active alert with these exact criteria.');
        }

        const created = await PriceAlertModel.create({
            userId,
            productId: input.productId,
            supplierId: input.supplierId ?? null,
            alertType: input.alertType,
            direction,
            targetPrice,
            isActive: true,
            notifyEmail: input.notifyEmail ?? true,
        });

        let triggeredImmediately = false;

        // If creating a TARGET_PRICE alert whose condition is already met by current latest price, notify immediately.
        if (input.alertType === PriceAlertType.TARGET_PRICE) {
            const latestFilter = {
                productId: input.productId,
                ...(input.supplierId ? { supplierId: input.supplierId } : {}),
            };
            const latestEntry = await PriceHistoryModel.findOne(latestFilter)
                .sort({ recordedAt: -1 })
                .populate('supplierId', 'name')
                .lean();

            if (latestEntry && doesPriceMatchAlert(created, latestEntry.price, null)) {
                const content = buildAlertNotificationContent({
                    alert: created,
                    product,
                    supplierName: supplier?.name ?? latestEntry.supplierId?.name ?? null,
                    price: latestEntry.price,
                    currency: latestEntry.currency ?? 'INR',
                    previousLowest: null,
                });

                const createdImmediate = await NotificationModel.create({
                    userId,
                    type: content.type,
                    severity: content.severity,
                    title: content.title,
                    message: content.message,
                    link: `/prices?productId=${String(product._id)}`,
                    metadataJson: {
                        alertId: String(created._id),
                        productId: String(product._id),
                        productName: product.name,
                        sku: product.sku,
                        triggeredPrice: latestEntry.price,
                        targetPrice,
                    },
                });
                notificationBroker.pushToUser(userId, formatNotification(createdImmediate.toObject()));

                await PriceAlertModel.updateOne(
                    { _id: created._id },
                    { $set: { lastTriggeredAt: new Date(), lastTriggeredPrice: latestEntry.price } }
                );
                triggeredImmediately = true;

                if (created.notifyEmail) {
                    const owner = await UserModel.findById(userId).select('name email isActive').lean();
                    if (owner && owner.isActive) {
                        sendPriceAlertEmail({
                            to: owner.email,
                            name: owner.name,
                            productName: product.name,
                            title: content.title,
                            message: content.message,
                            triggeredPrice: latestEntry.price,
                            currency: latestEntry.currency ?? 'INR',
                            supplierName: supplier?.name ?? latestEntry.supplierId?.name ?? null,
                            appUrl: env.APP_BASE_URL,
                        }).catch((err) => {
                            logger.warn('Failed sending immediate price alert email', {
                                userId,
                                error: err instanceof Error ? err.message : String(err),
                            });
                        });
                    }
                }
            }
        }

        const populated = await PriceAlertModel.findById(created._id)
            .populate('productId', 'sku name unit')
            .populate('supplierId', 'name region')
            .lean();

        return {
            alert: formatAlert(populated),
            triggeredImmediately,
        };
    },

    async updatePriceAlert(alertId, patch, userId) {
        const updateFields = {};
        if (patch.isActive !== undefined)
            updateFields.isActive = patch.isActive;
        if (patch.targetPrice !== undefined) {
            updateFields.targetPrice = Number(Number(patch.targetPrice).toFixed(2));
            updateFields.lastTriggeredAt = null;
            updateFields.lastTriggeredPrice = null;
        }
        if (patch.direction !== undefined) {
            updateFields.direction = patch.direction;
            updateFields.lastTriggeredAt = null;
            updateFields.lastTriggeredPrice = null;
        }
        if (patch.notifyEmail !== undefined)
            updateFields.notifyEmail = patch.notifyEmail;

        const existing = await PriceAlertModel.findOne({ _id: alertId, userId }).lean();
        if (!existing) {
            throw ApiError.notFound('Price alert not found');
        }
        if (existing.alertType === PriceAlertType.LOWEST_RATE && patch.targetPrice !== undefined) {
            throw ApiError.badRequest('Cannot set targetPrice on a LOWEST_RATE alert.');
        }

        const updated = await PriceAlertModel.findOneAndUpdate(
            { _id: alertId, userId },
            { $set: updateFields },
            { new: true }
        )
            .populate('productId', 'sku name unit')
            .populate('supplierId', 'name region')
            .lean();

        return formatAlert(updated);
    },

    async deletePriceAlert(alertId, userId) {
        const deleted = await PriceAlertModel.findOneAndDelete({ _id: alertId, userId }).lean();
        if (!deleted) {
            throw ApiError.notFound('Price alert not found');
        }
        return { deleted: true, id: alertId };
    },

    /**
     * Evaluate active user price alerts for newly recorded price entries.
     * Targets ONLY the specific user who configured each matching alert.
     */
    async evaluatePriceAlertsForEntries(entries) {
        if (!Array.isArray(entries) || entries.length === 0) {
            return { triggeredCount: 0 };
        }

        let triggeredCount = 0;

        for (const entry of entries) {
            const productId = String(entry.productId);
            const supplierId = entry.supplierId ? String(entry.supplierId) : null;
            const price = Number(entry.price);
            const currency = (entry.currency || 'INR').toUpperCase();

            const alerts = await PriceAlertModel.find({
                productId,
                isActive: true,
                $or: supplierId
                    ? [{ supplierId: null }, { supplierId }]
                    : [{ supplierId: null }],
            })
                .populate('userId', 'name email isActive')
                .populate('productId', 'sku name unit')
                .populate('supplierId', 'name')
                .lean();

            if (alerts.length === 0)
                continue;

            let supplierDocName = entry.supplierName ?? null;
            if (!supplierDocName && supplierId) {
                const supDoc = await SupplierModel.findById(supplierId).select('name').lean();
                supplierDocName = supDoc?.name ?? null;
            }

            const notificationsToCreate = [];
            const alertUpdates = [];
            const emailJobs = [];

            for (const alert of alerts) {
                const owner = alert.userId && typeof alert.userId === 'object' ? alert.userId : null;
                if (!owner || !owner.isActive)
                    continue;

                const previousLowest = alert.supplierId
                    ? (entry.previousSupplierMin ?? null)
                    : (entry.previousGlobalMin ?? null);

                if (!doesPriceMatchAlert(alert, price, previousLowest)) {
                    continue;
                }
                if (shouldSkipForCooldown(alert, price)) {
                    continue;
                }

                const product = alert.productId && typeof alert.productId === 'object' ? alert.productId : null;
                const alertSupplierName = alert.supplierId && typeof alert.supplierId === 'object'
                    ? alert.supplierId.name
                    : supplierDocName;

                const content = buildAlertNotificationContent({
                    alert,
                    product,
                    supplierName: alertSupplierName,
                    price,
                    currency,
                    previousLowest,
                });

                notificationsToCreate.push({
                    userId: owner._id,
                    type: content.type,
                    severity: content.severity,
                    title: content.title,
                    message: content.message,
                    link: `/prices?productId=${productId}`,
                    metadataJson: {
                        alertId: String(alert._id),
                        alertType: alert.alertType,
                        productId,
                        productName: product?.name ?? null,
                        sku: product?.sku ?? null,
                        supplierId,
                        supplierName: alertSupplierName,
                        triggeredPrice: price,
                        currency,
                        targetPrice: alert.targetPrice ?? null,
                        previousLowestPrice: previousLowest,
                    },
                });

                alertUpdates.push(PriceAlertModel.updateOne(
                    { _id: alert._id },
                    { $set: { lastTriggeredAt: new Date(), lastTriggeredPrice: price } }
                ));

                if (alert.notifyEmail && owner.email) {
                    emailJobs.push({
                        to: owner.email,
                        name: owner.name,
                        productName: product?.name ?? 'Tracked Product',
                        title: content.title,
                        message: content.message,
                        triggeredPrice: price,
                        currency,
                        supplierName: alertSupplierName,
                        appUrl: env.APP_BASE_URL,
                    });
                }
            }

            if (notificationsToCreate.length > 0) {
                const insertedNotifs = await NotificationModel.insertMany(notificationsToCreate);
                await Promise.all(alertUpdates);
                triggeredCount += notificationsToCreate.length;

                for (const doc of insertedNotifs) {
                    notificationBroker.pushToUser(String(doc.userId), formatNotification(doc.toObject()));
                }

                await AuditLogModel.create({
                    userId: null,
                    action: 'PRICE_ALERT_TRIGGERED',
                    entityType: 'PriceAlert',
                    entityId: productId,
                    metadataJson: {
                        triggeredCount: notificationsToCreate.length,
                        price,
                        currency,
                        recipientUserIds: notificationsToCreate.map((n) => String(n.userId)),
                    },
                });

                for (const mailPayload of emailJobs) {
                    sendPriceAlertEmail(mailPayload).catch((err) => {
                        logger.warn('Failed to send price alert email notification', {
                            to: mailPayload.to,
                            error: err instanceof Error ? err.message : String(err),
                        });
                    });
                }
            }
        }

        return { triggeredCount };
    },
};
