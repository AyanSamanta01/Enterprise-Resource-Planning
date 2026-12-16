import { z } from 'zod';
import { objectIdSchema } from '../../utils/validation.js';

export const trainForecastSchema = z.object({
    body: z
        .object({
        productId: objectIdSchema.optional(),
    })
        .default({}),
});

export const generateForecastSchema = z.object({
    params: z.object({
        productId: objectIdSchema,
    }),
    body: z.object({
        horizonDays: z.coerce.number().int().min(1).max(90).default(14),
    }),
});

export const latestForecastSchema = z.object({
    params: z.object({
        productId: objectIdSchema,
    }),
    query: z.object({
        horizonDays: z.coerce.number().int().min(1).max(90).default(14),
    }),
});
