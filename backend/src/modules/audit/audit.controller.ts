import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { auditService } from './audit.service';

export const auditController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const result = await auditService.list(req.query as never);
    res.json({ success: true, data: result });
  }),
};
