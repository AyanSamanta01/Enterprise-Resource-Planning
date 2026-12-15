import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { pricesService } from './prices.service';

export const pricesController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const entry = await pricesService.recordPrice(req.body, req.user!.id);
    res.status(201).json({ success: true, data: entry });
  }),

  bulkIngest: asyncHandler(async (req: Request, res: Response) => {
    const result = await pricesService.bulkIngest(req.body.entries, req.user!.id);
    res.status(201).json({ success: true, data: result });
  }),

  history: asyncHandler(async (req: Request, res: Response) => {
    const { days, supplierId } = req.query as unknown as { days: number; supplierId?: string };
    const data = await pricesService.getHistory(String(req.params.productId), days, supplierId);
    res.json({ success: true, data });
  }),

  vendors: asyncHandler(async (req: Request, res: Response) => {
    const data = await pricesService.compareVendors(String(req.params.productId));
    res.json({ success: true, data });
  }),
};
