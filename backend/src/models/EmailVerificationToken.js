import mongoose, { Schema } from 'mongoose';

const emailVerificationTokenSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
}, {
    collection: 'email_verification_tokens',
    timestamps: { createdAt: true, updatedAt: false },
});

emailVerificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
emailVerificationTokenSchema.index({ userId: 1, usedAt: 1 });

export const EmailVerificationTokenModel = mongoose.model('EmailVerificationToken', emailVerificationTokenSchema);
