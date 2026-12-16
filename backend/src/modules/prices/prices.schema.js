import { z } from 'zod';
import { PriceSourceType } from '../../constants/enums.js';
import { objectIdSchema } from '../../utils/validation.js';

export const createPriceSchema = z.object({
    body: z.object({
        productId: objectIdSchema,
        supplierId: objectIdSchema.nullable().optional(),
        price: z.coerce.number().positive(),
        currency: z.string().trim().min(3).max(5).default('INR'),
        sourceType: z.nativeEnum(PriceSourceType).default(PriceSourceType.MANUAL_ENTRY),
        recordedAt: z.coerce.date().optional(),
    }),
});

export const priceHistorySchema = z.object({
    params: z.object({
        productId: objectIdSchema,
    }),
    query: z.object({
        days: z.coerce.number().int().min(1).max(730).default(90),
        supplierId: objectIdSchema.optional(),
    }),
});

export const vendorComparisonSchema = z.object({
    params: z.object({
        productId: objectIdSchema,
    }),
});

export const bulkPricesSchema = z.object({
    body: z.object({
        entries: z
            .array(z.object({
            productId: objectIdSchema,
            supplierId: objectIdSchema.nullable().optional(),
            price: z.coerce.number().positive(),
            currency: z.string().trim().min(3).max(5).default('INR'),
            sourceType: z.nativeEnum(PriceSourceType).default(PriceSourceType.SUPPLIER_FEED),
            recordedAt: z.coerce.date().optional(),
        }))
            .min(1)
            .max(500),
    }),
});
