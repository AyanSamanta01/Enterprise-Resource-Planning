import mongoose, { Schema } from 'mongoose';
import { Recommendation } from '../constants/enums.js';

const priceForecastSchema = new Schema({
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    horizonDays: { type: Number, required: true, min: 1 },
    targetDate: { type: Date, required: true },
    predictedPrice: { type: Number, required: true },
    lowerBound: { type: Number, required: true },
    upperBound: { type: Number, required: true },
    modelName: { type: String, required: true },
    modelVersion: { type: String, required: true },
    mape: { type: Number, required: true },
    recommendation: { type: String, enum: Object.values(Recommendation), required: true },
}, {
    collection: 'price_forecasts',
    timestamps: { createdAt: true, updatedAt: false },
});

priceForecastSchema.index({ productId: 1, targetDate: 1 });
priceForecastSchema.index({ productId: 1, horizonDays: 1, targetDate: 1 });

export const PriceForecastModel = mongoose.model('PriceForecast', priceForecastSchema);
