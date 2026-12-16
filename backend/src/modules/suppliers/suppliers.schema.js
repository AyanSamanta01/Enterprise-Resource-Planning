import { z } from 'zod';
import { objectIdSchema } from '../../utils/validation.js';

export const supplierIdSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
});

export const createSupplierSchema = z.object({
    body: z.object({
        name: z.string().trim().min(2).max(120),
        contactEmail: z.string().trim().email(),
        phone: z.string().trim().min(6).max(30),
        region: z.string().trim().min(2).max(80),
        reliabilityScore: z.coerce.number().min(0).max(1).default(0.9),
    }),
});

export const updateSupplierSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
    body: z
        .object({
        name: z.string().trim().min(2).max(120).optional(),
        contactEmail: z.string().trim().email().optional(),
        phone: z.string().trim().min(6).max(30).optional(),
        region: z.string().trim().min(2).max(80).optional(),
        reliabilityScore: z.coerce.number().min(0).max(1).optional(),
    })
        .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    }),
});
