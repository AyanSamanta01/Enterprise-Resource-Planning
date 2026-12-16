import mongoose, { Schema } from 'mongoose';

const refreshTokenSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    userAgent: { type: String },
}, {
    collection: 'refresh_tokens',
    timestamps: { createdAt: true, updatedAt: false },
});

// MongoDB TTL index automatically purges expired refresh tokens
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshTokenSchema.index({ userId: 1, revokedAt: 1 });
refreshTokenSchema.index({ userId: 1, tokenHash: 1 });

export const RefreshTokenModel = mongoose.model('RefreshToken', refreshTokenSchema);
