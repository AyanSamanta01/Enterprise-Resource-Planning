import mongoose, { Schema } from 'mongoose';
import { PriceAlertDirection, PriceAlertType } from '../constants/enums.js';

const priceAlertSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
    alertType: {
        type: String,
        enum: Object.values(PriceAlertType),
        required: true,
    },
    direction: {
        type: String,
        enum: Object.values(PriceAlertDirection),
        default: PriceAlertDirection.BELOW,
    },
    targetPrice: { type: Number, default: null, min: 0.01 },
    isActive: { type: Boolean, default: true, index: true },
    notifyEmail: { type: Boolean, default: true },
    lastTriggeredAt: { type: Date, default: null },
    lastTriggeredPrice: { type: Number, default: null },
}, {
    collection: 'price_alerts',
    timestamps: true,
    toJSON: {
        transform(_doc, ret) {
            ret.id = String(ret._id);
            ret.userId = String(ret.userId);
            ret.productId = String(ret.productId);
            if (ret.supplierId)
                ret.supplierId = String(ret.supplierId);
            delete ret._id;
            delete ret.__v;
            return ret;
        },
    },
});

priceAlertSchema.index({ productId: 1, isActive: 1 });
priceAlertSchema.index({ userId: 1, productId: 1, alertType: 1, createdAt: -1 });

export const PriceAlertModel = mongoose.model('PriceAlert', priceAlertSchema);
