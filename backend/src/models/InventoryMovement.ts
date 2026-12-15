import mongoose, { Document, Schema, Types } from 'mongoose';
import { MovementType } from '../types/enums';

export interface IInventoryMovement extends Document {
  productId: Types.ObjectId;
  supplierId: Types.ObjectId;
  changeQty: number;
  movementType: MovementType;
  reason: string;
  performedBy: Types.ObjectId;
  createdAt: Date;
}

const inventoryMovementSchema = new Schema<IInventoryMovement>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    changeQty: { type: Number, required: true },
    movementType: { type: String, enum: Object.values(MovementType), required: true },
    reason: { type: String, required: true, trim: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    collection: 'inventory_movements',
    timestamps: { createdAt: true, updatedAt: false },
  }
);

inventoryMovementSchema.index({ productId: 1, createdAt: -1 });
inventoryMovementSchema.index({ supplierId: 1, createdAt: -1 });

export const InventoryMovementModel = mongoose.model<IInventoryMovement>(
  'InventoryMovement',
  inventoryMovementSchema
);
