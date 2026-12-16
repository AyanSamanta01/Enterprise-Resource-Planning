import mongoose, { Document, Schema } from 'mongoose';
import { Role } from '../types/enums';

export interface IUserAddress {
  street: string;
  area: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  phone: string;
  dob: string;
  address: IUserAddress;
  isActive: boolean;
  isEmailVerified: boolean;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userAddressSchema = new Schema<IUserAddress>(
  {
    street: { type: String, trim: true, default: '' },
    area: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    postalCode: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: 'India' },
  },
  { _id: false }
);

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: Object.values(Role), default: Role.VIEWER, required: true },
    phone: { type: String, trim: true, default: '' },
    dob: { type: String, trim: true, default: '' },
    address: { type: userAddressSchema, default: () => ({}) },
    isActive: { type: Boolean, default: true, required: true },
    isEmailVerified: { type: Boolean, default: false, required: true },
    emailVerifiedAt: { type: Date, default: null },
  },
  {
    collection: 'users',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1, isActive: 1 });

export const UserModel = mongoose.model<IUser>('User', userSchema);
