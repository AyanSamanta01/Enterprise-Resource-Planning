import { z } from 'zod';
import { MovementType } from '../../constants/enums.js';
import { objectIdSchema } from '../../utils/validation.js';

export const createMovementSchema = z.object({
    body: z.object({
        productId: objectIdSchema,
        supplierId: objectIdSchema,
        movementType: z.nativeEnum(MovementType),
        quantity: z.coerce.number().refine((v) => v !== 0, 'Quantity cannot be zero'),
        unitCost: z.coerce.number().positive().optional(),
        reason: z.string().trim().min(2).max(250),
    }),
});

export const productMovementsSchema = z.object({
    params: z.object({
        productId: objectIdSchema,
    }),
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
});

export const listMovementsSchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        productId: objectIdSchema.optional(),
        supplierId: objectIdSchema.optional(),
        movementType: z.nativeEnum(MovementType).optional(),
    }),
});

export const reservationSchema = z.object({
    body: z.object({
        productId: objectIdSchema,
        supplierId: objectIdSchema,
        action: z.enum(['RESERVE', 'RELEASE']),
        quantity: z.coerce.number().positive(),
        reason: z.string().trim().min(2).max(250).default('Order allocation'),
    }),
});
