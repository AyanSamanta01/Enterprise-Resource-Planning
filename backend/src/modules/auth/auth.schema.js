import { z } from 'zod';
import { Role } from '../../constants/enums.js';
import { objectIdSchema } from '../../utils/validation.js';

export const registerSchema = z.object({
    body: z.object({
        name: z.string().trim().min(2).max(100),
        email: z.string().trim().email().toLowerCase(),
        password: z.string().min(6).max(128),
        role: z.nativeEnum(Role).default(Role.VIEWER),
    }),
});

export const loginSchema = z.object({
    body: z.object({
        email: z.string().trim().email().toLowerCase(),
        password: z.string().min(1),
    }),
});

export const refreshSchema = z.object({
    body: z.object({
        refreshToken: z.string().min(1),
    }),
});

export const verifyEmailBodySchema = z.object({
    body: z.object({
        token: z.string().trim().min(16, 'Invalid verification token'),
    }),
});

export const verifyEmailQuerySchema = z.object({
    query: z.object({
        token: z.string().trim().min(16, 'Invalid verification token'),
    }),
});

export const resendVerificationSchema = z.object({
    body: z.object({
        email: z.string().trim().email().toLowerCase(),
    }),
});

export const updateUserRoleSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
    body: z.object({
        role: z.nativeEnum(Role),
        isActive: z.boolean().optional(),
    }),
});

export const userIdParamSchema = z.object({
    params: z.object({
        id: objectIdSchema,
    }),
});

export const changePasswordSchema = z.object({
    body: z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(6).max(128),
    }),
});

export const updateProfileSchema = z.object({
    body: z.object({
        name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
        phone: z.string().trim().max(25).optional().default(''),
        dob: z
            .string()
            .trim()
            .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Date of birth must be YYYY-MM-DD')
            .optional()
            .default(''),
        address: z
            .object({
            street: z.string().trim().max(150).optional().default(''),
            area: z.string().trim().max(150).optional().default(''),
            city: z.string().trim().max(80).optional().default(''),
            state: z.string().trim().max(80).optional().default(''),
            postalCode: z.string().trim().max(20).optional().default(''),
            country: z.string().trim().max(80).optional().default('India'),
        })
            .optional(),
    }),
});

export const deleteOwnAccountSchema = z.object({
    body: z.object({
        confirmText: z.literal('DELETE', {
            errorMap: () => ({ message: 'Type DELETE to confirm permanent account deletion' }),
        }),
    }),
});
