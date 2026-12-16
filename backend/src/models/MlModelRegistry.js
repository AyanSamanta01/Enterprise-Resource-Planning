import mongoose, { Schema } from 'mongoose';

const mlModelRegistrySchema = new Schema({
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, unique: true },
    productName: { type: String },
    status: { type: String, enum: ['TRAINED', 'FALLBACK'], required: true },
    modelName: { type: String, required: true },
    modelVersion: { type: String, required: true },
    artifactPath: { type: String, required: true },
    metrics: {
        mae: { type: Number, required: true },
        rmse: { type: Number, required: true },
        mape: { type: Number, required: true },
        directionalAccuracy: { type: Number, required: true },
        baselineMape: { type: Number },
        sampleCount: { type: Number, required: true },
    },
    trainedAt: { type: Date, default: Date.now, required: true },
}, {
    collection: 'ml_model_registry',
    timestamps: true,
});

mlModelRegistrySchema.index({ trainedAt: -1 });

export const MlModelRegistryModel = mongoose.model('MlModelRegistry', mlModelRegistrySchema);
