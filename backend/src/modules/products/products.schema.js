import { z } from 'zod';
import { AvailabilityStatus } from '../../constants/enums.js';
import { objectIdSchema } from '../../utils/validation.js';

export const listProductsSchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        search: z.string().trim().optional(),
        category: z.string().trim().optional(),
        status: z.nativeEnum(AvailabilityStatus).optional(),
        sortBy: z
            .enum(['name', 'sku', 'category', 'reorderLevel', 'createdAt', 'updatedAt'])
            .default('createdAt'),
        order: z.enum(['asc', 'desc']).default('desc'),
    }),
});

export const productIdSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
});

export const createProductSchema = z.object({
    body: z.object({
        sku: z.string().trim().min(2).max(50).toUpperCase(),
        name: z.string().trim().min(2).max(150),
        category: z.string().trim().min(2).max(80),
        unit: z.string().trim().min(1).max(30),
        reorderLevel: z.coerce.number().min(0),
        targetSafetyStock: z.coerce.number().min(0),
    }),
});

export const updateProductSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
    body: z
        .object({
        sku: z.string().trim().min(2).max(50).toUpperCase().optional(),
        name: z.string().trim().min(2).max(150).optional(),
        category: z.string().trim().min(2).max(80).optional(),
        unit: z.string().trim().min(1).max(30).optional(),
        reorderLevel: z.coerce.number().min(0).optional(),
        targetSafetyStock: z.coerce.number().min(0).optional(),
    })
        .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    }),
});
