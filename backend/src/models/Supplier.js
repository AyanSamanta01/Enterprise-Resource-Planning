import mongoose, { Schema } from 'mongoose';

const supplierSchema = new Schema({
    name: { type: String, required: true, unique: true, trim: true },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    region: { type: String, required: true, trim: true },
    reliabilityScore: { type: Number, default: 0.9, min: 0, max: 1 },
}, {
    collection: 'suppliers',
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

export const SupplierModel = mongoose.model('Supplier', supplierSchema);
