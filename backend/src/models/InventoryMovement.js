import mongoose, { Schema } from 'mongoose';
import { MovementType } from '../constants/enums.js';

const inventoryMovementSchema = new Schema({
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    changeQty: { type: Number, required: true },
    movementType: { type: String, enum: Object.values(MovementType), required: true },
    reason: { type: String, required: true, trim: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, {
    collection: 'inventory_movements',
    timestamps: { createdAt: true, updatedAt: false },
});

inventoryMovementSchema.index({ productId: 1, createdAt: -1 });
inventoryMovementSchema.index({ supplierId: 1, createdAt: -1 });

export const InventoryMovementModel = mongoose.model('InventoryMovement', inventoryMovementSchema);
