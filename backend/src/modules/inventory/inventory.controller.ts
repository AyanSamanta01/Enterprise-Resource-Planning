import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { inventoryService } from './inventory.service';

export const inventoryController = {
  overview: asyncHandler(async (_req: Request, res: Response) => {
    const data = await inventoryService.getOverview();
    res.json({ success: true, data });
  }),

  recordMovement: asyncHandler(async (req: Request, res: Response) => {
    const data = await inventoryService.recordMovement(req.body, req.user!.id);
    res.status(201).json({ success: true, data });
  }),

  listMovements: asyncHandler(async (req: Request, res: Response) => {
    const data = await inventoryService.listMovements(req.query as never);
    res.json({ success: true, data });
  }),

  updateReservation: asyncHandler(async (req: Request, res: Response) => {
    const data = await inventoryService.updateReservation(req.body, req.user!.id);
    res.json({ success: true, data });
  }),

  getProductMovements: asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query as unknown as { page: number; limit: number };
    const data = await inventoryService.getProductMovements(
      String(req.params.productId),
      page,
      limit
    );
    res.json({ success: true, data });
  }),
};
