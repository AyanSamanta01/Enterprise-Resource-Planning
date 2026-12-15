import mongoose, { Document, Schema, Types } from 'mongoose';
import { PriceSourceType } from '../types/enums';

export interface IPriceHistory extends Document {
  productId: Types.ObjectId;
  supplierId: Types.ObjectId | null;
  price: number;
  currency: string;
  sourceType: PriceSourceType;
  recordedAt: Date;
}

const priceHistorySchema = new Schema<IPriceHistory>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', uppercase: true, trim: true },
    sourceType: { type: String, enum: Object.values(PriceSourceType), required: true },
    recordedAt: { type: Date, default: Date.now, required: true },
  },
  {
    collection: 'price_history',
  }
);

priceHistorySchema.index({ productId: 1, recordedAt: -1 });
priceHistorySchema.index({ productId: 1, supplierId: 1, recordedAt: -1 });

export const PriceHistoryModel = mongoose.model<IPriceHistory>(
  'PriceHistory',
  priceHistorySchema
);
