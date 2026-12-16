import { asyncHandler } from '../../utils/asyncHandler.js';
import { productsService } from './products.service.js';

export const productsController = {
    list: asyncHandler(async (req, res) => {
        const result = await productsService.list(req.query);
        res.json({ success: true, data: result });
    }),

    getById: asyncHandler(async (req, res) => {
        const product = await productsService.getById(String(req.params.id));
        res.json({ success: true, data: product });
    }),

    create: asyncHandler(async (req, res) => {
        const product = await productsService.create(req.body, req.user.id);
        res.status(201).json({ success: true, data: product });
    }),

    update: asyncHandler(async (req, res) => {
        const product = await productsService.update(String(req.params.id), req.body, req.user.id);
        res.json({ success: true, data: product });
    }),

    remove: asyncHandler(async (req, res) => {
        const result = await productsService.remove(String(req.params.id), req.user.id);
        res.json({ success: true, data: result });
    }),
};
