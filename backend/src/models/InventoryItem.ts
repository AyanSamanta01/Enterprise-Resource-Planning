import mongoose, { Document, Schema, Types } from 'mongoose';
import { AvailabilityStatus } from '../types/enums';

export interface IInventoryItem extends Document {
  productId: Types.ObjectId;
  supplierId: Types.ObjectId;
  availableQty: number;
  reservedQty: number;
  unitCost: number;
  availabilityStatus: AvailabilityStatus;
  lastRestockedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const inventoryItemSchema = new Schema<IInventoryItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    availableQty: { type: Number, default: 0, required: true },
    reservedQty: { type: Number, default: 0, required: true },
    unitCost: { type: Number, required: true, min: 0 },
    availabilityStatus: {
      type: String,
      enum: Object.values(AvailabilityStatus),
      required: true,
      index: true,
    },
    lastRestockedAt: { type: Date, default: null },
  },
  {
    collection: 'inventory_items',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        ret.productId = String(ret.productId);
        ret.supplierId = String(ret.supplierId);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

inventoryItemSchema.index({ productId: 1, supplierId: 1 }, { unique: true });

export const InventoryItemModel = mongoose.model<IInventoryItem>(
  'InventoryItem',
  inventoryItemSchema
);
