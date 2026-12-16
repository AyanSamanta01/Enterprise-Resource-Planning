import { z } from 'zod';
import { PurchaseOrderStatus } from '../../constants/enums.js';
import { objectIdSchema } from '../../utils/validation.js';

export const listPurchaseOrdersSchema = z.object({
    query: z.object({
        status: z.nativeEnum(PurchaseOrderStatus).optional(),
        productId: objectIdSchema.optional(),
    }),
});

export const createPurchaseOrderSchema = z.object({
    body: z.object({
        productId: objectIdSchema,
        supplierId: objectIdSchema,
        quantity: z.coerce.number().int().min(1).max(1_000_000),
        unitPrice: z.coerce.number().positive(),
        sourceSignal: z.enum(['BUY_NOW', 'WAIT', 'HOLD', 'MANUAL']).default('MANUAL'),
        expectedDeliveryDate: z.string().trim().optional(),
        notes: z.string().trim().max(400).optional(),
    }),
});

export const purchaseOrderIdParamSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
});
