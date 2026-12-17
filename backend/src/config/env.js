import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z
        .string()
        .min(1, 'MONGODB_URI is required')
        .refine((val) => val.startsWith('mongodb://') || val.startsWith('mongodb+srv://'), 'MONGODB_URI must start with mongodb:// or mongodb+srv://'),
    JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
    JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
    ML_SERVICE_URL: z.string().url().default('http://127.0.0.1:8000'),
    ML_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
    ML_SERVICE_API_KEY: z.string().optional().default(''),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    FRONTEND_URL: z.string().url().default('http://localhost:5173'),
    APP_BASE_URL: z.string().url().default('http://localhost:5173'),
    DEFAULT_ADMIN_NAME: z.string().min(2).default('PulseERP Admin'),
    DEFAULT_ADMIN_EMAIL: z.string().email().default('admin@gmail.com'),
    DEFAULT_ADMIN_PASSWORD: z.string().min(8).default('Admin@123'),
    SMTP_HOST: z.string().default('smtp.gmail.com'),
    SMTP_PORT: z.coerce.number().int().positive().default(465),
    SMTP_USER: z.string().optional().default(''),
    SMTP_PASS: z.string().optional().default(''),
    SMTP_FROM: z.string().optional().default('PulseERP <noreply@erp.local>'),
    GMAIL_WEBHOOK_URL: z.string().optional().default(''),
    GMAIL_WEBHOOK_SECRET: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
    process.exit(1);
}

export const env = parsed.data;
