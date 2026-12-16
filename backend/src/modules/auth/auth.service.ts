import { createHash, createHmac, randomBytes, randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { runInTransaction } from '../../config/db';
import { env } from '../../config/env';
import { sendWelcomeVerificationEmail } from '../../config/mailer';
import { AuditLogModel } from '../../models/AuditLog';
import { EmailVerificationTokenModel } from '../../models/EmailVerificationToken';
import { RefreshTokenModel } from '../../models/RefreshToken';
import { UserModel } from '../../models/User';
import { Role } from '../../types/enums';
import { ApiError } from '../../utils/ApiError';

const BCRYPT_ROUNDS = 10;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

interface RefreshPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

function parseDurationMs(spec: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/.exec(spec.trim());
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return amount * (multipliers[unit] ?? 86_400_000);
}

function hashRefreshToken(token: string): string {
  return createHmac('sha256', env.JWT_REFRESH_SECRET).update(token).digest('hex');
}

function hashVerificationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function issueTokens(user: { id: string; email: string; role: Role }): TokenPair {
  const accessToken = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: 'access' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN } as SignOptions
  );

  const refreshToken = jwt.sign(
    { sub: user.id, jti: randomUUID(), type: 'refresh' },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN } as SignOptions
  );

  return { accessToken, refreshToken };
}

export const authService = {
  async register(
    input: { name: string; email: string; password: string; role?: Role },
    _userAgent?: string
  ) {
    const existing = await UserModel.findOne({ email: input.email }).lean();
    if (existing) {
      if (!existing.isEmailVerified) {
        throw ApiError.conflict(
          'This email is already registered and awaiting verification. Please check your Gmail or click Resend Verification Email.'
        );
      }
      throw ApiError.conflict('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const assignedRole = input.role ?? Role.VIEWER;
    const rawVerifyToken = randomBytes(32).toString('hex');
    const tokenHash = hashVerificationToken(rawVerifyToken);

    const createdUser = await runInTransaction(async (session) => {
      const [created] = await UserModel.create(
        [
          {
            name: input.name,
            email: input.email,
            passwordHash,
            role: assignedRole,
            isEmailVerified: false,
            emailVerifiedAt: null,
          },
        ],
        { session }
      );

      const userId = String(created._id);

      await EmailVerificationTokenModel.create(
        [
          {
            userId: created._id,
            tokenHash,
            expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
          },
        ],
        { session }
      );

      await AuditLogModel.create(
        [
          {
            userId: created._id,
            action: 'USER_REGISTERED',
            entityType: 'User',
            entityId: userId,
            metadataJson: { email: created.email, role: created.role, isEmailVerified: false },
          },
        ],
        { session }
      );

      return {
        id: userId,
        name: created.name,
        email: created.email,
        role: created.role,
        isActive: created.isActive,
        isEmailVerified: created.isEmailVerified,
        createdAt: created.createdAt,
      };
    });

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
      emailSent: mailResult.sent,
      message: mailResult.sent
        ? `Welcome email sent to ${createdUser.email}. Please verify your email before signing in.`
        : `Account created, but email delivery failed (${mailResult.error ?? 'SMTP unavailable'}). Free cloud hosts often block SMTP ports 465/587.`,
    };
  },

  async verifyEmail(rawToken: string) {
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
      await EmailVerificationTokenModel.updateOne(
        { _id: tokenDoc._id },
        { $set: { usedAt: now } },
        { session }
      );

      if (!user.isEmailVerified) {
        await UserModel.updateOne(
          { _id: user._id },
          { $set: { isEmailVerified: true, emailVerifiedAt: now } },
          { session }
        );
      }

      await AuditLogModel.create(
        [
          {
            userId: user._id,
            action: 'USER_EMAIL_VERIFIED',
            entityType: 'User',
            entityId: String(user._id),
            metadataJson: { email: user.email },
          },
        ],
        { session }
      );

      return {
        verified: true,
        email: user.email,
        message: 'Email verified successfully. You can now sign in to PulseERP.',
      };
    });
  },

  async resendVerification(email: string) {
    const user = await UserModel.findOne({ email });
    if (!user || !user.isActive || user.isEmailVerified) {
      return {
        sent: true,
        message:
          'If an unverified account exists for this email, a fresh verification link has been sent.',
      };
    }

    const rawVerifyToken = randomBytes(32).toString('hex');
    const tokenHash = hashVerificationToken(rawVerifyToken);

    await runInTransaction(async (session) => {
      await EmailVerificationTokenModel.updateMany(
        { userId: user._id, usedAt: null },
        { $set: { usedAt: new Date() } },
        { session }
      );

      await EmailVerificationTokenModel.create(
        [
          {
            userId: user._id,
            tokenHash,
            expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
          },
        ],
        { session }
      );

      await AuditLogModel.create(
        [
          {
            userId: user._id,
            action: 'EMAIL_VERIFICATION_RESENT',
            entityType: 'User',
            entityId: String(user._id),
            metadataJson: { email: user.email },
          },
        ],
        { session }
      );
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

  async login(input: { email: string; password: string }, userAgent?: string) {
    const user = await UserModel.findOne({ email: input.email });
    if (!user || !user.isActive) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    if (!user.isEmailVerified) {
      throw new ApiError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please verify your email address before signing in. Check your Gmail inbox or resend the verification link.'
      );
    }

    const userId = String(user._id);
    const tokens = issueTokens({ id: userId, email: user.email, role: user.role });
    const tokenHash = hashRefreshToken(tokens.refreshToken);
    const refreshTtlMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 86_400_000);

    await runInTransaction(async (session) => {
      await RefreshTokenModel.create(
        [
          {
            userId: user._id,
            tokenHash,
            expiresAt: new Date(Date.now() + refreshTtlMs),
            userAgent,
          },
        ],
        { session }
      );

      await AuditLogModel.create(
        [
          {
            userId: user._id,
            action: 'USER_LOGIN',
            entityType: 'User',
            entityId: userId,
            metadataJson: { email: user.email },
          },
        ],
        { session }
      );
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

  async refresh(refreshToken: string, userAgent?: string) {
    let payload: RefreshPayload;
    try {
      payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as RefreshPayload;
    } catch {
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
      await RefreshTokenModel.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      throw ApiError.unauthorized('Refresh token already rotated or revoked');
    }

    const userId = String(user._id);
    const tokens = issueTokens({ id: userId, email: user.email, role: user.role });
    const newRefreshHash = hashRefreshToken(tokens.refreshToken);
    const refreshTtlMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 86_400_000);

    await runInTransaction(async (session) => {
      await RefreshTokenModel.updateOne(
        { _id: tokenDoc._id },
        { $set: { revokedAt: new Date() } },
        { session }
      );

      await RefreshTokenModel.create(
        [
          {
            userId: user._id,
            tokenHash: newRefreshHash,
            expiresAt: new Date(Date.now() + refreshTtlMs),
            userAgent,
          },
        ],
        { session }
      );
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

  async getProfile(userId: string) {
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

  async updateProfile(
    userId: string,
    input: {
      name: string;
      phone?: string;
      dob?: string;
      address?: {
        street?: string;
        area?: string;
        city?: string;
        state?: string;
        postalCode?: string;
        country?: string;
      };
    }
  ) {
    const normalizedAddress = {
      street: input.address?.street ?? '',
      area: input.address?.area ?? '',
      city: input.address?.city ?? '',
      state: input.address?.state ?? '',
      postalCode: input.address?.postalCode ?? '',
      country: input.address?.country ?? 'India',
    };

    return runInTransaction(async (session) => {
      const updated = await UserModel.findByIdAndUpdate(
        userId,
        {
          $set: {
            name: input.name,
            phone: input.phone ?? '',
            dob: input.dob ?? '',
            address: normalizedAddress,
          },
        },
        { new: true, session }
      )
        .select('-passwordHash')
        .lean();

      if (!updated) {
        throw ApiError.notFound('User not found');
      }

      await AuditLogModel.create(
        [
          {
            userId: updated._id,
            action: 'USER_PROFILE_UPDATED',
            entityType: 'User',
            entityId: userId,
            metadataJson: { name: updated.name, dob: updated.dob ?? '' },
          },
        ],
        { session }
      );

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
    const users = await UserModel.find().select('-passwordHash').sort({ createdAt: 1 }).lean();
    return users.map((u) => ({
      id: String(u._id),
      name: u.name,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      isEmailVerified: u.isEmailVerified,
      createdAt: u.createdAt,
    }));
  },

  async updateUserRole(targetId: string, actorId: string, role: Role, isActive?: boolean) {
    return runInTransaction(async (session) => {
      const updated = await UserModel.findByIdAndUpdate(
        targetId,
        {
          $set: {
            role,
            ...(isActive !== undefined ? { isActive } : {}),
          },
        },
        { new: true, session }
      )
        .select('-passwordHash')
        .lean();

      if (!updated) {
        throw ApiError.notFound('User not found');
      }

      await AuditLogModel.create(
        [
          {
            userId: actorId,
            action: 'USER_ROLE_UPDATED',
            entityType: 'User',
            entityId: targetId,
            metadataJson: { role, ...(isActive !== undefined ? { isActive } : {}) },
          },
        ],
        { session }
      );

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

  async logout(userId: string) {
    await runInTransaction(async (session) => {
      await RefreshTokenModel.updateMany(
        { userId, revokedAt: null },
        { $set: { revokedAt: new Date() } },
        { session }
      );
      await AuditLogModel.create(
        [
          {
            userId,
            action: 'USER_LOGOUT',
            entityType: 'User',
            entityId: userId,
            metadataJson: {},
          },
        ],
        { session }
      );
    });
    return { loggedOut: true };
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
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
      await RefreshTokenModel.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } },
        { session }
      );
      await AuditLogModel.create(
        [
          {
            userId: user._id,
            action: 'USER_PASSWORD_CHANGED',
            entityType: 'User',
            entityId: userId,
            metadataJson: {},
          },
        ],
        { session }
      );
    });

    return { updated: true };
  },

  async deleteOwnAccount(userId: string) {
    return runInTransaction(async (session) => {
      const user = await UserModel.findById(userId).session(session).lean();
      if (!user) {
        throw ApiError.notFound('User not found');
      }

      await RefreshTokenModel.deleteMany({ userId: user._id }, { session });
      await EmailVerificationTokenModel.deleteMany({ userId: user._id }, { session });
      await AuditLogModel.create(
        [
          {
            userId: null,
            action: 'USER_ACCOUNT_DELETED',
            entityType: 'User',
            entityId: userId,
            metadataJson: { email: user.email, role: user.role },
          },
        ],
        { session }
      );
      await UserModel.deleteOne({ _id: user._id }, { session });

      return { deleted: true };
    });
  },
};
