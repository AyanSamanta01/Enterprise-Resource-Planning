import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { forecastsService } from './forecasts.service';

export const forecastsController = {
  train: asyncHandler(async (req: Request, res: Response) => {
    const result = await forecastsService.trainModels(req.body?.productId, req.user!.id);
    res.json({ success: true, data: result });
  }),

  generate: asyncHandler(async (req: Request, res: Response) => {
    const result = await forecastsService.generateForecast(
      String(req.params.productId),
      req.body.horizonDays,
      req.user!.id
    );
    res.status(201).json({ success: true, data: result });
  }),

  latest: asyncHandler(async (req: Request, res: Response) => {
    const { horizonDays } = req.query as unknown as { horizonDays: number };
    const result = await forecastsService.getLatest(String(req.params.productId), horizonDays);
    res.json({ success: true, data: result });
  }),

  models: asyncHandler(async (_req: Request, res: Response) => {
    const models = await forecastsService.listModelRegistry();
    res.json({ success: true, data: models });
  }),
};
