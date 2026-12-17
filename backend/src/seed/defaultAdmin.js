import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ApprovalStatus, Role } from '../constants/enums.js';
import { UserModel } from '../models/User.js';

/**
 * Ensures at least one active, verified ADMIN user exists on startup.
 * Safe no-op when an active approved admin already exists.
 */
export async function ensureDefaultAdmin() {
    const existingAdmin = await UserModel.exists({
        role: Role.ADMIN,
        isActive: true,
        approvalStatus: ApprovalStatus.APPROVED,
    });
    if (existingAdmin) {
        return { created: false, email: null };
    }

    const email = env.DEFAULT_ADMIN_EMAIL.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(env.DEFAULT_ADMIN_PASSWORD, 10);
    const verifiedAt = new Date();

    const byEmail = await UserModel.findOne({ email });
    if (byEmail) {
        byEmail.name = env.DEFAULT_ADMIN_NAME;
        byEmail.passwordHash = passwordHash;
        byEmail.role = Role.ADMIN;
        byEmail.approvalStatus = ApprovalStatus.APPROVED;
        byEmail.isActive = true;
        byEmail.isEmailVerified = true;
        byEmail.emailVerifiedAt = byEmail.emailVerifiedAt ?? verifiedAt;
        await byEmail.save();
        logger.info('Default Admin account restored', { email });
        return { created: true, email };
    }

    await UserModel.create({
        name: env.DEFAULT_ADMIN_NAME,
        email,
        passwordHash,
        role: Role.ADMIN,
        approvalStatus: ApprovalStatus.APPROVED,
        isActive: true,
        isEmailVerified: true,
        emailVerifiedAt: verifiedAt,
    });

    logger.info('Default Admin account created', { email });
    return { created: true, email };
}
