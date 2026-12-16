import { z } from 'zod';
import { objectIdSchema } from '../../utils/validation.js';

export const listAuditLogsSchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(25),
        action: z.string().trim().optional(),
        entityType: z.string().trim().optional(),
        userId: objectIdSchema.optional(),
    }),
});
