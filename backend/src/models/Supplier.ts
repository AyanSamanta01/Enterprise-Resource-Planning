import mongoose, { Document, Schema } from 'mongoose';

export interface ISupplier extends Document {
  name: string;
  contactEmail: string;
  phone: string;
  region: string;
  reliabilityScore: number;
  createdAt: Date;
  updatedAt: Date;
}

const supplierSchema = new Schema<ISupplier>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    region: { type: String, required: true, trim: true },
    reliabilityScore: { type: Number, default: 0.9, min: 0, max: 1 },
  },
  {
    collection: 'suppliers',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const SupplierModel = mongoose.model<ISupplier>('Supplier', supplierSchema);
