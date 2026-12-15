import mongoose, { Document, Schema, Types } from 'mongoose';
import { Recommendation } from '../types/enums';

export interface IPriceForecast extends Document {
  productId: Types.ObjectId;
  horizonDays: number;
  targetDate: Date;
  predictedPrice: number;
  lowerBound: number;
  upperBound: number;
  modelName: string;
  modelVersion: string;
  mape: number;
  recommendation: Recommendation;
  createdAt: Date;
}

const priceForecastSchema = new Schema<IPriceForecast>(
  {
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
  },
  {
    collection: 'price_forecasts',
    timestamps: { createdAt: true, updatedAt: false },
  }
);

priceForecastSchema.index({ productId: 1, targetDate: 1 });
priceForecastSchema.index({ productId: 1, horizonDays: 1, targetDate: 1 });

export const PriceForecastModel = mongoose.model<IPriceForecast>(
  'PriceForecast',
  priceForecastSchema
);
