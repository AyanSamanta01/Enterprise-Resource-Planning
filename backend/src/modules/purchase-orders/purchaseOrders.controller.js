import { asyncHandler } from '../../utils/asyncHandler.js';
import { purchaseOrdersService } from './purchaseOrders.service.js';

export const purchaseOrdersController = {
    list: asyncHandler(async (req, res) => {
        const items = await purchaseOrdersService.list(req.query);
        res.json({ success: true, data: items });
    }),

    create: asyncHandler(async (req, res) => {
        const po = await purchaseOrdersService.create(req.body, req.user.id);
        res.status(201).json({ success: true, data: po });
    }),

    approve: asyncHandler(async (req, res) => {
        const po = await purchaseOrdersService.approve(String(req.params.id), req.user.id);
        res.json({ success: true, data: po });
    }),

    receive: asyncHandler(async (req, res) => {
        const po = await purchaseOrdersService.receive(String(req.params.id), req.user.id);
        res.json({ success: true, data: po });
    }),

    cancel: asyncHandler(async (req, res) => {
        const po = await purchaseOrdersService.cancel(String(req.params.id), req.user.id);
        res.json({ success: true, data: po });
    }),
};
