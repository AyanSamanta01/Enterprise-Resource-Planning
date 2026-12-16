import { asyncHandler } from '../../utils/asyncHandler.js';
import { forecastsService } from './forecasts.service.js';

export const forecastsController = {
    train: asyncHandler(async (req, res) => {
        const result = await forecastsService.trainModels(req.body?.productId, req.user.id);
        res.json({ success: true, data: result });
    }),

    generate: asyncHandler(async (req, res) => {
        const result = await forecastsService.generateForecast(String(req.params.productId), req.body.horizonDays, req.user.id);
        res.status(201).json({ success: true, data: result });
    }),

    latest: asyncHandler(async (req, res) => {
        const { horizonDays } = req.query;
        const result = await forecastsService.getLatest(String(req.params.productId), horizonDays);
        res.json({ success: true, data: result });
    }),

    accuracy: asyncHandler(async (req, res) => {
        const { horizonDays } = req.query;
        const result = await forecastsService.getAccuracy(String(req.params.productId), horizonDays);
        res.json({ success: true, data: result });
    }),

    models: asyncHandler(async (_req, res) => {
        const models = await forecastsService.listModelRegistry();
        res.json({ success: true, data: models });
    }),
};
