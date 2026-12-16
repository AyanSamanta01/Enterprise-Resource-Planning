import { asyncHandler } from '../../utils/asyncHandler.js';
import { dashboardService } from './dashboard.service.js';

export const dashboardController = {
    kpis: asyncHandler(async (_req, res) => {
        const data = await dashboardService.getKpis();
        res.json({ success: true, data });
    }),
};
