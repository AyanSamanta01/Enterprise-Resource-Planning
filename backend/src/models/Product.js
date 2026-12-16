import mongoose, { Schema } from 'mongoose';

const productSchema = new Schema({
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    unit: { type: String, required: true, trim: true },
    reorderLevel: { type: Number, required: true, min: 0 },
    targetSafetyStock: { type: Number, required: true, min: 0 },
}, {
    collection: 'products',
    timestamps: true,
    toJSON: {
        transform(_doc, ret) {
            ret.id = String(ret._id);
            delete ret._id;
            delete ret.__v;
            return ret;
        },
    },
});

productSchema.index({ name: 'text', sku: 'text', category: 'text' });

export const ProductModel = mongoose.model('Product', productSchema);
