import { z } from 'zod';
import { Role } from '../../types/enums';
import { objectIdSchema } from '../../utils/validation';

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

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6).max(128),
  }),
});
