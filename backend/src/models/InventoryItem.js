import mongoose, { Schema } from 'mongoose';
import { AvailabilityStatus } from '../constants/enums.js';

const inventoryItemSchema = new Schema({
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
}, {
    collection: 'inventory_items',
    timestamps: true,
    toJSON: {
        transform(_doc, ret) {
            ret.id = String(ret._id);
            ret.productId = String(ret.productId);
            ret.supplierId = String(ret.supplierId);
            delete ret._id;
            delete ret.__v;
            return ret;
        },
    },
});

inventoryItemSchema.index({ productId: 1, supplierId: 1 }, { unique: true });

export const InventoryItemModel = mongoose.model('InventoryItem', inventoryItemSchema);
