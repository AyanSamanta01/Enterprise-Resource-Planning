import { asyncHandler } from '../../utils/asyncHandler.js';
import { inventoryService } from './inventory.service.js';

export const inventoryController = {
    overview: asyncHandler(async (_req, res) => {
        const data = await inventoryService.getOverview();
        res.json({ success: true, data });
    }),

    recordMovement: asyncHandler(async (req, res) => {
        const data = await inventoryService.recordMovement(req.body, req.user.id);
        res.status(201).json({ success: true, data });
    }),

    listMovements: asyncHandler(async (req, res) => {
        const data = await inventoryService.listMovements(req.query);
        res.json({ success: true, data });
    }),

    updateReservation: asyncHandler(async (req, res) => {
        const data = await inventoryService.updateReservation(req.body, req.user.id);
        res.json({ success: true, data });
    }),

    getProductMovements: asyncHandler(async (req, res) => {
        const { page, limit } = req.query;
        const data = await inventoryService.getProductMovements(String(req.params.productId), page, limit);
        res.json({ success: true, data });
    }),
};
