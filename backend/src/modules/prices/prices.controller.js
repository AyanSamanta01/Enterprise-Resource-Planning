import { asyncHandler } from '../../utils/asyncHandler.js';
import { pricesService } from './prices.service.js';

export const pricesController = {
    create: asyncHandler(async (req, res) => {
        const entry = await pricesService.recordPrice(req.body, req.user.id);
        res.status(201).json({ success: true, data: entry });
    }),

    bulkIngest: asyncHandler(async (req, res) => {
        const result = await pricesService.bulkIngest(req.body.entries, req.user.id);
        res.status(201).json({ success: true, data: result });
    }),

    history: asyncHandler(async (req, res) => {
        const { days, supplierId } = req.query;
        const data = await pricesService.getHistory(String(req.params.productId), days, supplierId);
        res.json({ success: true, data });
    }),

    vendors: asyncHandler(async (req, res) => {
        const data = await pricesService.compareVendors(String(req.params.productId));
        res.json({ success: true, data });
    }),
};
