import mongoose, { Schema } from 'mongoose';
import { ApprovalStatus, Role } from '../constants/enums.js';

const userAddressSchema = new Schema({
    street: { type: String, trim: true, default: '' },
    area: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    postalCode: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: 'India' },
}, { _id: false });

const userSchema = new Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: Object.values(Role), default: Role.VIEWER, required: true },
    approvalStatus: { type: String, enum: Object.values(ApprovalStatus), default: ApprovalStatus.APPROVED, required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    phone: { type: String, trim: true, default: '' },
    dob: { type: String, trim: true, default: '' },
    address: { type: userAddressSchema, default: () => ({}) },
    isActive: { type: Boolean, default: true, required: true },
    isEmailVerified: { type: Boolean, default: false, required: true },
    emailVerifiedAt: { type: Date, default: null },
}, {
    collection: 'users',
    timestamps: true,
    toJSON: {
        transform(_doc, ret) {
            ret.id = String(ret._id);
            delete ret._id;
            delete ret.__v;
            delete ret.passwordHash;
            return ret;
        },
    },
});

userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ approvalStatus: 1, createdAt: -1 });

export const UserModel = mongoose.model('User', userSchema);
