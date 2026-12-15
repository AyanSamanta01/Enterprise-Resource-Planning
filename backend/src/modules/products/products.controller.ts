import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { productsService } from './products.service';

export const productsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const result = await productsService.list(req.query as never);
    res.json({ success: true, data: result });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const product = await productsService.getById(String(req.params.id));
    res.json({ success: true, data: product });
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const product = await productsService.create(req.body, req.user!.id);
    res.status(201).json({ success: true, data: product });
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const product = await productsService.update(String(req.params.id), req.body, req.user!.id);
    res.json({ success: true, data: product });
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    const result = await productsService.remove(String(req.params.id), req.user!.id);
    res.json({ success: true, data: result });
  }),
};
