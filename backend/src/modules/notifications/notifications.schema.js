import { z } from 'zod';
import { PriceAlertDirection, PriceAlertType } from '../../constants/enums.js';
import { objectIdSchema } from '../../utils/validation.js';

export const listNotificationsSchema = z.object({
    query: z.object({
        unreadOnly: z.coerce.boolean().optional().default(false),
        limit: z.coerce.number().int().min(1).max(100).optional().default(30),
    }),
});

export const notificationIdParamSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
});

export const listPriceAlertsSchema = z.object({
    query: z.object({
        productId: objectIdSchema.optional(),
    }),
});

export const createPriceAlertSchema = z.object({
    body: z.object({
        productId: objectIdSchema,
        supplierId: objectIdSchema.nullable().optional(),
        alertType: z.enum([PriceAlertType.TARGET_PRICE, PriceAlertType.LOWEST_RATE]),
        direction: z.enum([PriceAlertDirection.BELOW, PriceAlertDirection.ABOVE]).optional().default(PriceAlertDirection.BELOW),
        targetPrice: z.number().positive('Target price must be greater than 0').nullable().optional(),
        notifyEmail: z.boolean().optional().default(true),
    }).superRefine((val, ctx) => {
        if (val.alertType === PriceAlertType.TARGET_PRICE && (val.targetPrice === null || val.targetPrice === undefined)) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['targetPrice'],
                message: 'Target price is required for TARGET_PRICE alerts.',
            });
        }
    }),
});

export const updatePriceAlertSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
    body: z.object({
        isActive: z.boolean().optional(),
        targetPrice: z.number().positive('Target price must be greater than 0').optional(),
        direction: z.enum([PriceAlertDirection.BELOW, PriceAlertDirection.ABOVE]).optional(),
        notifyEmail: z.boolean().optional(),
    }).refine((val) => val.isActive !== undefined || val.targetPrice !== undefined || val.direction !== undefined || val.notifyEmail !== undefined, {
        message: 'At least one field must be provided to update the alert.',
    }),
});

export const priceAlertIdParamSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
});
