import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { reportsService } from './reports.service';

export const reportsController = {
  inventoryCsv: asyncHandler(async (_req: Request, res: Response) => {
    const csv = await reportsService.inventoryCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventory-report.csv"');
    res.send(csv);
  }),

  forecastsCsv: asyncHandler(async (_req: Request, res: Response) => {
    const csv = await reportsService.forecastsCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="forecasts-report.csv"');
    res.send(csv);
  }),
};
