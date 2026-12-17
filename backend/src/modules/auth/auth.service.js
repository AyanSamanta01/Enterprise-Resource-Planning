import { createHash, createHmac, randomBytes, randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { runInTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { sendWelcomeVerificationEmail } from '../../config/mailer.js';
import { AuditLogModel } from '../../models/AuditLog.js';
import { EmailVerificationTokenModel } from '../../models/EmailVerificationToken.js';
import { NotificationModel } from '../../models/Notification.js';
import { PriceAlertModel } from '../../models/PriceAlert.js';
import { RefreshTokenModel } from '../../models/RefreshToken.js';
import { UserModel } from '../../models/User.js';
import { ApprovalStatus, NotificationType, Role } from '../../constants/enums.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { ApiError } from '../../utils/ApiError.js';

const BCRYPT_ROUNDS = 10;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

function parseDurationMs(spec, fallbackMs) {
    const match = /^(\d+)([smhd])$/.exec(spec.trim());
    if (!match)
        return fallbackMs;
    const amount = Number(match[1]);
    const unit = match[2];
    const multipliers = {
        s: 1000,
        m: 60_000,
        h: 3_600_000,
        d: 86_400_000,
    };
    return amount * (multipliers[unit] ?? 86_400_000);
}

function hashRefreshToken(token) {
    return createHmac('sha256', env.JWT_REFRESH_SECRET).update(token).digest('hex');
}

function hashVerificationToken(token) {
    return createHash('sha256').update(token).digest('hex');
}

function issueTokens(user) {
    const accessToken = jwt.sign({ sub: user.id, email: user.email, role: user.role, type: 'access' }, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES_IN });

    const refreshToken = jwt.sign({ sub: user.id, jti: randomUUID(), type: 'refresh' }, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_EXPIRES_IN });

    return { accessToken, refreshToken };
}

export const authService = {
    async register(input, _userAgent) {
        const existing = await UserModel.findOne({ email: input.email }).lean();
        if (existing) {
            if (existing.approvalStatus === ApprovalStatus.PENDING) {
                throw ApiError.conflict('An application for this email is already pending Admin approval.');
            }
            if (!existing.isEmailVerified) {
                throw ApiError.conflict('This email is already registered and awaiting verification. Please check your Gmail or click Resend Verification Email.');
            }
            throw ApiError.conflict('An account with this email already exists');
        }

        const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
        const assignedRole = input.role ?? Role.VIEWER;
        const requiresApproval = assignedRole === Role.MANAGER || assignedRole === Role.ADMIN;
        const approvalStatus = requiresApproval ? ApprovalStatus.PENDING : ApprovalStatus.APPROVED;
        const rawVerifyToken = requiresApproval ? null : randomBytes(32).toString('hex');
        const tokenHash = rawVerifyToken ? hashVerificationToken(rawVerifyToken) : null;

        const createdUser = await runInTransaction(async (session) => {
            const [created] = await UserModel.create([
                {
                    name: input.name,
                    email: input.email,
                    passwordHash,
                    role: assignedRole,
                    approvalStatus,
                    isEmailVerified: false,
                    emailVerifiedAt: null,
                },
            ], { session });

            const userId = String(created._id);

            if (tokenHash) {
                await EmailVerificationTokenModel.create([
                    {
                        userId: created._id,
                        tokenHash,
                        expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
                    },
                ], { session });
            }

            await AuditLogModel.create([
                {
                    userId: created._id,
                    action: requiresApproval ? 'ROLE_APPLICATION_PENDING' : 'USER_REGISTERED',
                    entityType: 'User',
                    entityId: userId,
                    metadataJson: {
                        email: created.email,
                        name: created.name,
                        role: created.role,
                        approvalStatus,
                        isEmailVerified: false,
                    },
                },
            ], { session });

            return {
                id: userId,
                name: created.name,
                email: created.email,
                role: created.role,
                approvalStatus: created.approvalStatus,
                isActive: created.isActive,
                isEmailVerified: created.isEmailVerified,
                createdAt: created.createdAt,
            };
        });

        if (requiresApproval) {
            notificationsService.notifyAdmins({
                type: NotificationType.ADMIN_ROLE_APPLICATION,
                title: `Role Approval Requested (${createdUser.role})`,
                message: `${createdUser.name} (${createdUser.email}) applied for ${createdUser.role} access. Review in System & Audit.`,
                severity: 'warning',
                link: '/admin',
                metadata: { applicantId: createdUser.id, role: createdUser.role, email: createdUser.email },
            }).catch(() => {});

            return {
                user: createdUser,
                verificationRequired: true,
                approvalRequired: true,
                emailSent: false,
                message: `Application submitted for ${createdUser.role} role! Your request is awaiting Admin approval in System & Audit. Once an Admin clicks OK, a verification link will be sent to ${createdUser.email}.`,
            };
        }

        const verifyUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/verify-email?token=${rawVerifyToken}`;
        const mailResult = await sendWelcomeVerificationEmail({
            to: createdUser.email,
            name: createdUser.name,
            role: createdUser.role,
            verifyUrl,
        });

        return {
            user: createdUser,
            verificationRequired: true,
            approvalRequired: false,
            emailSent: mailResult.sent,
            message: mailResult.sent
                ? `Welcome email sent to ${createdUser.email}. Please verify your email before signing in.`
                : `Account created, but email delivery failed (${mailResult.error ?? 'SMTP unavailable'}). Free cloud hosts often block SMTP ports 465/587.`,
        };
    },

    async verifyEmail(rawToken) {
        const tokenHash = hashVerificationToken(rawToken);
        const tokenDoc = await EmailVerificationTokenModel.findOne({ tokenHash });

        if (!tokenDoc || tokenDoc.usedAt !== null || tokenDoc.expiresAt <= new Date()) {
            throw ApiError.badRequest('Verification link is invalid or has expired');
        }

        return runInTransaction(async (session) => {
            const user = await UserModel.findById(tokenDoc.userId).session(session);
            if (!user || !user.isActive) {
                throw ApiError.notFound('Associated user account was not found');
            }

            const now = new Date();
            await EmailVerificationTokenModel.updateOne({ _id: tokenDoc._id }, { $set: { usedAt: now } }, { session });

            if (!user.isEmailVerified) {
                await UserModel.updateOne({ _id: user._id }, { $set: { isEmailVerified: true, emailVerifiedAt: now } }, { session });
            }

            await AuditLogModel.create([
                {
                    userId: user._id,
                    action: 'USER_EMAIL_VERIFIED',
                    entityType: 'User',
                    entityId: String(user._id),
                    metadataJson: { email: user.email },
                },
            ], { session });

            return {
                verified: true,
                email: user.email,
                message: 'Email verified successfully. You can now sign in to PulseERP.',
            };
        });
    },

    async resendVerification(email) {
        const user = await UserModel.findOne({ email });
        if (!user || !user.isActive || user.isEmailVerified) {
            return {
                sent: true,
                message: 'If an unverified account exists for this email, a fresh verification link has been sent.',
            };
        }

        if (user.approvalStatus === ApprovalStatus.PENDING) {
            return {
                sent: false,
                message: 'This account is still awaiting Admin approval. Once an Admin clicks OK, the verification email will be sent.',
            };
        }

        if (user.approvalStatus === ApprovalStatus.REJECTED) {
            return {
                sent: false,
                message: 'This account application was declined by an Administrator.',
            };
        }

        const rawVerifyToken = randomBytes(32).toString('hex');
        const tokenHash = hashVerificationToken(rawVerifyToken);

        await runInTransaction(async (session) => {
            await EmailVerificationTokenModel.updateMany({ userId: user._id, usedAt: null }, { $set: { usedAt: new Date() } }, { session });

            await EmailVerificationTokenModel.create([
                {
                    userId: user._id,
                    tokenHash,
                    expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
                },
            ], { session });

            await AuditLogModel.create([
                {
                    userId: user._id,
                    action: 'EMAIL_VERIFICATION_RESENT',
                    entityType: 'User',
                    entityId: String(user._id),
                    metadataJson: { email: user.email },
                },
            ], { session });
        });

        const verifyUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/verify-email?token=${rawVerifyToken}`;
        const mailResult = await sendWelcomeVerificationEmail({
            to: user.email,
            name: user.name,
            role: user.role,
            verifyUrl,
        });

        return {
            sent: mailResult.sent,
            message: mailResult.sent
                ? 'A fresh verification link has been sent. Check your inbox (and spam folder).'
                : `Could not deliver verification email (${mailResult.error || 'mail server unreachable'}). Note: free cloud hosts like Render block outbound SMTP ports 465/587 unless GMAIL_WEBHOOK_URL is configured.`,
        };
    },

    async login(input, userAgent) {
        const user = await UserModel.findOne({ email: input.email });
        if (!user || !user.isActive) {
            throw ApiError.unauthorized('Invalid email or password');
        }

        const valid = await bcrypt.compare(input.password, user.passwordHash);
        if (!valid) {
            throw ApiError.unauthorized('Invalid email or password');
        }

        if (user.approvalStatus === ApprovalStatus.PENDING) {
            throw new ApiError(403, 'APPROVAL_PENDING', 'Your application is awaiting Admin approval. Once approved, a verification link will be sent to your Gmail.');
        }

        if (user.approvalStatus === ApprovalStatus.REJECTED) {
            throw new ApiError(403, 'APPROVAL_REJECTED', 'Your role application was declined by an Administrator.');
        }

        if (!user.isEmailVerified) {
            throw new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Please verify your email address before signing in. Check your Gmail inbox or resend the verification link.');
        }

        const userId = String(user._id);
        const tokens = issueTokens({ id: userId, email: user.email, role: user.role });
        const tokenHash = hashRefreshToken(tokens.refreshToken);
        const refreshTtlMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 86_400_000);

        await runInTransaction(async (session) => {
            await RefreshTokenModel.create([
                {
                    userId: user._id,
                    tokenHash,
                    expiresAt: new Date(Date.now() + refreshTtlMs),
                    userAgent,
                },
            ], { session });

            await AuditLogModel.create([
                {
                    userId: user._id,
                    action: 'USER_LOGIN',
                    entityType: 'User',
                    entityId: userId,
                    metadataJson: { email: user.email },
                },
            ], { session });
        });

        return {
            user: {
                id: userId,
                name: user.name,
                email: user.email,
                role: user.role,
                isActive: user.isActive,
                isEmailVerified: user.isEmailVerified,
            },
            tokens,
        };
    },

    async refresh(refreshToken, userAgent) {
        let payload;
        try {
            payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
        }
        catch {
            throw ApiError.unauthorized('Invalid or expired refresh token');
        }

        if (payload.type !== 'refresh' || !payload.sub) {
            throw ApiError.unauthorized('Invalid refresh token payload');
        }

        const user = await UserModel.findById(payload.sub);
        if (!user || !user.isActive || !user.isEmailVerified) {
            throw ApiError.unauthorized('Refresh session no longer valid');
        }

        const incomingHash = hashRefreshToken(refreshToken);
        const tokenDoc = await RefreshTokenModel.findOne({
            userId: user._id,
            tokenHash: incomingHash,
        });

        if (!tokenDoc || tokenDoc.expiresAt <= new Date()) {
            throw ApiError.unauthorized('Refresh token expired or invalid');
        }

        if (tokenDoc.revokedAt !== null) {
            await RefreshTokenModel.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
            throw ApiError.unauthorized('Refresh token already rotated or revoked');
        }

        const userId = String(user._id);
        const tokens = issueTokens({ id: userId, email: user.email, role: user.role });
        const newRefreshHash = hashRefreshToken(tokens.refreshToken);
        const refreshTtlMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 86_400_000);

        await runInTransaction(async (session) => {
            await RefreshTokenModel.updateOne({ _id: tokenDoc._id }, { $set: { revokedAt: new Date() } }, { session });

            await RefreshTokenModel.create([
                {
                    userId: user._id,
                    tokenHash: newRefreshHash,
                    expiresAt: new Date(Date.now() + refreshTtlMs),
                    userAgent,
                },
            ], { session });
        });

        return {
            user: {
                id: userId,
                name: user.name,
                email: user.email,
                role: user.role,
                isActive: user.isActive,
                isEmailVerified: user.isEmailVerified,
            },
            tokens,
        };
    },

    async getProfile(userId) {
        const user = await UserModel.findById(userId).select('-passwordHash').lean();
        if (!user) {
            throw ApiError.notFound('User not found');
        }
        return {
            id: String(user._id),
            name: user.name,
            email: user.email,
            role: user.role,
            phone: user.phone ?? '',
            dob: user.dob ?? '',
            address: {
                street: user.address?.street ?? '',
                area: user.address?.area ?? '',
                city: user.address?.city ?? '',
                state: user.address?.state ?? '',
                postalCode: user.address?.postalCode ?? '',
                country: user.address?.country ?? 'India',
            },
            isActive: user.isActive,
            isEmailVerified: user.isEmailVerified,
            emailVerifiedAt: user.emailVerifiedAt,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        };
    },

    async updateProfile(userId, input) {
        const normalizedAddress = {
            street: input.address?.street ?? '',
            area: input.address?.area ?? '',
            city: input.address?.city ?? '',
            state: input.address?.state ?? '',
            postalCode: input.address?.postalCode ?? '',
            country: input.address?.country ?? 'India',
        };

        return runInTransaction(async (session) => {
            const updated = await UserModel.findByIdAndUpdate(userId, {
                $set: {
                    name: input.name,
                    phone: input.phone ?? '',
                    dob: input.dob ?? '',
                    address: normalizedAddress,
                },
            }, { new: true, session })
                .select('-passwordHash')
                .lean();

            if (!updated) {
                throw ApiError.notFound('User not found');
            }

            await AuditLogModel.create([
                {
                    userId: updated._id,
                    action: 'USER_PROFILE_UPDATED',
                    entityType: 'User',
                    entityId: userId,
                    metadataJson: { name: updated.name, dob: updated.dob ?? '' },
                },
            ], { session });

            return {
                id: String(updated._id),
                name: updated.name,
                email: updated.email,
                role: updated.role,
                phone: updated.phone ?? '',
                dob: updated.dob ?? '',
                address: {
                    street: updated.address?.street ?? '',
                    area: updated.address?.area ?? '',
                    city: updated.address?.city ?? '',
                    state: updated.address?.state ?? '',
                    postalCode: updated.address?.postalCode ?? '',
                    country: updated.address?.country ?? 'India',
                },
                isActive: updated.isActive,
                isEmailVerified: updated.isEmailVerified,
                emailVerifiedAt: updated.emailVerifiedAt,
                createdAt: updated.createdAt,
                updatedAt: updated.updatedAt,
            };
        });
    },

    async listUsers() {
        const users = await UserModel.find().select('-passwordHash').sort({ createdAt: -1 }).lean();
        return users.map((u) => ({
            id: String(u._id),
            name: u.name,
            email: u.email,
            role: u.role,
            approvalStatus: u.approvalStatus ?? ApprovalStatus.APPROVED,
            approvedAt: u.approvedAt ?? null,
            isActive: u.isActive,
            isEmailVerified: u.isEmailVerified,
            createdAt: u.createdAt,
        }));
    },

    async approveUserApplication(targetId, actorId) {
        const rawVerifyToken = randomBytes(32).toString('hex');
        const tokenHash = hashVerificationToken(rawVerifyToken);

        const approvedUser = await runInTransaction(async (session) => {
            const target = await UserModel.findById(targetId).session(session);
            if (!target) {
                throw ApiError.notFound('User not found');
            }
            if (target.approvalStatus === ApprovalStatus.APPROVED) {
                throw ApiError.badRequest('User application is already approved');
            }

            const now = new Date();
            target.approvalStatus = ApprovalStatus.APPROVED;
            target.isActive = true;
            target.approvedBy = actorId;
            target.approvedAt = now;
            await target.save({ session });

            await EmailVerificationTokenModel.updateMany(
                { userId: target._id, usedAt: null },
                { $set: { usedAt: now } },
                { session }
            );

            await EmailVerificationTokenModel.create([
                {
                    userId: target._id,
                    tokenHash,
                    expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
                },
            ], { session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'ROLE_APPLICATION_APPROVED',
                    entityType: 'User',
                    entityId: targetId,
                    metadataJson: {
                        email: target.email,
                        name: target.name,
                        role: target.role,
                    },
                },
            ], { session });

            await NotificationModel.updateMany(
                {
                    type: NotificationType.ADMIN_ROLE_APPLICATION,
                    'metadataJson.applicantId': String(targetId),
                    isRead: false,
                },
                { $set: { isRead: true, readAt: now } },
                { session }
            );

            return {
                id: String(target._id),
                name: target.name,
                email: target.email,
                role: target.role,
                approvalStatus: target.approvalStatus,
                approvedAt: target.approvedAt,
                isActive: target.isActive,
                isEmailVerified: target.isEmailVerified,
                createdAt: target.createdAt,
            };
        });

        const verifyUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/verify-email?token=${rawVerifyToken}`;
        const mailResult = await sendWelcomeVerificationEmail({
            to: approvedUser.email,
            name: approvedUser.name,
            role: approvedUser.role,
            verifyUrl,
            approvedByAdmin: true,
        });

        return {
            user: approvedUser,
            emailSent: mailResult.sent,
            message: mailResult.sent
                ? `Approved ${approvedUser.name} (${approvedUser.role}) and sent verification email to ${approvedUser.email}.`
                : `Approved ${approvedUser.name} (${approvedUser.role}), but Gmail delivery failed (${mailResult.error || 'mail server unreachable'}).`,
        };
    },

    async rejectUserApplication(targetId, actorId) {
        return runInTransaction(async (session) => {
            const target = await UserModel.findById(targetId).session(session);
            if (!target) {
                throw ApiError.notFound('User not found');
            }
            if (target.approvalStatus !== ApprovalStatus.PENDING) {
                throw ApiError.badRequest('Only pending applications can be declined');
            }

            target.approvalStatus = ApprovalStatus.REJECTED;
            target.isActive = false;
            await target.save({ session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'ROLE_APPLICATION_REJECTED',
                    entityType: 'User',
                    entityId: targetId,
                    metadataJson: {
                        email: target.email,
                        name: target.name,
                        role: target.role,
                    },
                },
            ], { session });

            await NotificationModel.updateMany(
                {
                    type: NotificationType.ADMIN_ROLE_APPLICATION,
                    'metadataJson.applicantId': String(targetId),
                    isRead: false,
                },
                { $set: { isRead: true, readAt: new Date() } },
                { session }
            );

            return {
                id: String(target._id),
                name: target.name,
                email: target.email,
                role: target.role,
                approvalStatus: target.approvalStatus,
                isActive: target.isActive,
                isEmailVerified: target.isEmailVerified,
            };
        });
    },

    async reopenUserApplication(targetId, actorId) {
        const reopened = await runInTransaction(async (session) => {
            const target = await UserModel.findById(targetId).session(session);
            if (!target) {
                throw ApiError.notFound('User not found');
            }
            if (target.approvalStatus !== ApprovalStatus.REJECTED) {
                throw ApiError.badRequest('Only rejected applications can be reopened');
            }

            target.approvalStatus = ApprovalStatus.PENDING;
            target.isActive = false;
            await target.save({ session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'ROLE_APPLICATION_REOPENED',
                    entityType: 'User',
                    entityId: targetId,
                    metadataJson: {
                        email: target.email,
                        name: target.name,
                        role: target.role,
                    },
                },
            ], { session });

            return {
                id: String(target._id),
                name: target.name,
                email: target.email,
                role: target.role,
                approvalStatus: target.approvalStatus,
                isActive: target.isActive,
                isEmailVerified: target.isEmailVerified,
                createdAt: target.createdAt,
            };
        });

        notificationsService.notifyAdmins({
            type: NotificationType.ADMIN_ROLE_APPLICATION,
            title: `Rejected Case Reopened (${reopened.role})`,
            message: `${reopened.name} (${reopened.email}) case reopened. You can now select a role and approve in System & Audit.`,
            severity: 'warning',
            link: '/admin',
            metadata: { applicantId: reopened.id, role: reopened.role, email: reopened.email },
        }).catch(() => {});

        return reopened;
    },

    async updateUserRole(targetId, actorId, role, isActive) {
        if (String(targetId) === String(actorId)) {
            throw ApiError.forbidden('You cannot change your own role or deactivate your own account.');
        }
        return runInTransaction(async (session) => {
            const existing = await UserModel.findById(targetId).session(session).lean();
            if (!existing) {
                throw ApiError.notFound('User not found');
            }
            if (existing.approvalStatus === ApprovalStatus.REJECTED) {
                throw ApiError.badRequest('This rejected application is locked. Reopen the case first before selecting a role.');
            }

            const updated = await UserModel.findByIdAndUpdate(targetId, {
                $set: {
                    role,
                    ...(isActive !== undefined ? { isActive } : {}),
                },
            }, { new: true, session })
                .select('-passwordHash')
                .lean();

            if (!updated) {
                throw ApiError.notFound('User not found');
            }

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'USER_ROLE_UPDATED',
                    entityType: 'User',
                    entityId: targetId,
                    metadataJson: { role, ...(isActive !== undefined ? { isActive } : {}) },
                },
            ], { session });

            return {
                id: String(updated._id),
                name: updated.name,
                email: updated.email,
                role: updated.role,
                isActive: updated.isActive,
                isEmailVerified: updated.isEmailVerified,
            };
        });
    },

    async logout(userId) {
        await runInTransaction(async (session) => {
            await RefreshTokenModel.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } }, { session });
            await AuditLogModel.create([
                {
                    userId,
                    action: 'USER_LOGOUT',
                    entityType: 'User',
                    entityId: userId,
                    metadataJson: {},
                },
            ], { session });
        });
        return { loggedOut: true };
    },

    async changePassword(userId, currentPassword, newPassword) {
        const user = await UserModel.findById(userId);
        if (!user || !user.isActive) {
            throw ApiError.unauthorized('User not found');
        }

        const valid = await bcrypt.compare(currentPassword, user.passwordHash);
        if (!valid) {
            throw ApiError.badRequest('Current password is incorrect');
        }

        const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

        await runInTransaction(async (session) => {
            await UserModel.updateOne({ _id: user._id }, { $set: { passwordHash } }, { session });
            await RefreshTokenModel.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } }, { session });
            await AuditLogModel.create([
                {
                    userId: user._id,
                    action: 'USER_PASSWORD_CHANGED',
                    entityType: 'User',
                    entityId: userId,
                    metadataJson: {},
                },
            ], { session });
        });

        return { updated: true };
    },

    async deleteOwnAccount(userId) {
        return runInTransaction(async (session) => {
            const user = await UserModel.findById(userId).session(session).lean();
            if (!user) {
                throw ApiError.notFound('User not found');
            }

            await RefreshTokenModel.deleteMany({ userId: user._id }, { session });
            await EmailVerificationTokenModel.deleteMany({ userId: user._id }, { session });
            await NotificationModel.deleteMany({ userId: user._id }, { session });
            await PriceAlertModel.deleteMany({ userId: user._id }, { session });
            await AuditLogModel.create([
                {
                    userId: null,
                    action: 'USER_ACCOUNT_DELETED',
                    entityType: 'User',
                    entityId: userId,
                    metadataJson: { email: user.email, role: user.role },
                },
            ], { session });
            await UserModel.deleteOne({ _id: user._id }, { session });

            return { deleted: true };
        });
    },
};
