import mongoose, { Schema } from 'mongoose';
import { PurchaseOrderStatus } from '../constants/enums.js';

const purchaseOrderSchema = new Schema({
    poNumber: { type: String, required: true, unique: true, trim: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0.01 },
    totalAmount: { type: Number, required: true, min: 0 },
    status: {
        type: String,
        enum: Object.values(PurchaseOrderStatus),
        default: PurchaseOrderStatus.DRAFT,
        required: true,
        index: true,
    },
    sourceSignal: {
        type: String,
        enum: ['BUY_NOW', 'WAIT', 'HOLD', 'MANUAL'],
        default: 'MANUAL',
    },
    expectedDeliveryDate: { type: Date, default: null },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    receivedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    receivedAt: { type: Date, default: null },
}, {
    collection: 'purchase_orders',
    timestamps: true,
    toJSON: {
        transform(_doc, ret) {
            ret.id = String(ret._id);
            ret.productId = String(ret.productId);
            ret.supplierId = String(ret.supplierId);
            if (ret.createdBy)
                ret.createdBy = String(ret.createdBy);
            if (ret.approvedBy)
                ret.approvedBy = String(ret.approvedBy);
            if (ret.receivedBy)
                ret.receivedBy = String(ret.receivedBy);
            delete ret._id;
            delete ret.__v;
            return ret;
        },
    },
});

purchaseOrderSchema.index({ status: 1, createdAt: -1 });
purchaseOrderSchema.index({ productId: 1, createdAt: -1 });

export const PurchaseOrderModel = mongoose.model('PurchaseOrder', purchaseOrderSchema);
