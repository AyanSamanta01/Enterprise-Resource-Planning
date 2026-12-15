import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { dashboardService } from './dashboard.service';

export const dashboardController = {
  kpis: asyncHandler(async (_req: Request, res: Response) => {
    const data = await dashboardService.getKpis();
    res.json({ success: true, data });
  }),
};
