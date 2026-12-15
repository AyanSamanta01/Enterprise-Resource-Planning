import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { suppliersService } from './suppliers.service';

export const suppliersController = {
  list: asyncHandler(async (_req: Request, res: Response) => {
    const suppliers = await suppliersService.list();
    res.json({ success: true, data: suppliers });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const supplier = await suppliersService.getById(String(req.params.id));
    res.json({ success: true, data: supplier });
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const supplier = await suppliersService.create(req.body, req.user!.id);
    res.status(201).json({ success: true, data: supplier });
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const supplier = await suppliersService.update(String(req.params.id), req.body, req.user!.id);
    res.json({ success: true, data: supplier });
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    const result = await suppliersService.remove(String(req.params.id), req.user!.id);
    res.json({ success: true, data: result });
  }),
};
