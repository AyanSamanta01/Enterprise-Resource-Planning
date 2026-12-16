import { z } from 'zod';
import { objectIdSchema } from '../../utils/validation.js';

const auditFilterQueryFields = {
    action: z.string().trim().optional(),
    entityType: z.string().trim().optional(),
    userId: objectIdSchema.optional(),
    duration: z.enum(['1m', '3m', '6m', 'custom']).optional(),
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
};

export const listAuditLogsSchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(25),
        ...auditFilterQueryFields,
    }),
});

export const exportAuditLogsSchema = z.object({
    query: z.object({
        ...auditFilterQueryFields,
    }),
});
