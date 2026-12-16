import { runInTransaction } from '../../config/db.js';
import { AuditLogModel } from '../../models/AuditLog.js';
import { InventoryItemModel } from '../../models/InventoryItem.js';
import { InventoryMovementModel } from '../../models/InventoryMovement.js';
import { MlModelRegistryModel } from '../../models/MlModelRegistry.js';
import { PriceForecastModel } from '../../models/PriceForecast.js';
import { PriceHistoryModel } from '../../models/PriceHistory.js';
import { ProductModel } from '../../models/Product.js';
import { ApiError } from '../../utils/ApiError.js';
import { computeAvailabilityStatus } from '../../utils/availability.js';
import { cache } from '../../utils/cache.js';
import { buildPaginationMeta } from '../../utils/pagination.js';

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const productsService = {
    async list(query) {
        const filter = {};

        if (query.search) {
            const rx = new RegExp(escapeRegex(query.search), 'i');
            filter.$or = [{ name: rx }, { sku: rx }, { category: rx }];
        }

        if (query.category && query.category !== 'ALL') {
            filter.category = new RegExp(`^${escapeRegex(query.category)}$`, 'i');
        }

        const sortDir = query.order === 'asc' ? 1 : -1;
        const allProducts = await ProductModel.find(filter)
            .sort({ [query.sortBy]: sortDir })
            .lean();

        const productIds = allProducts.map((p) => p._id);

        const [inventoryItems, recentPrices, latestForecasts, categories] = await Promise.all([
            InventoryItemModel.find({ productId: { $in: productIds } })
                .populate('supplierId', 'name region reliabilityScore')
                .lean(),
            PriceHistoryModel.aggregate([
                { $match: { productId: { $in: productIds } } },
                { $sort: { recordedAt: -1 } },
                {
                    $group: {
                        _id: '$productId',
                        prices: {
                            $push: { price: '$price', currency: '$currency', recordedAt: '$recordedAt' },
                        },
                    },
                },
                { $project: { prices: { $slice: ['$prices', 2] } } },
            ]),
            PriceForecastModel.aggregate([
                { $match: { productId: { $in: productIds } } },
                { $sort: { createdAt: -1 } },
                {
                    $group: {
                        _id: '$productId',
                        recommendation: { $first: '$recommendation' },
                        predictedPrice: { $first: '$predictedPrice' },
                        horizonDays: { $first: '$horizonDays' },
                        mape: { $first: '$mape' },
                    },
                },
            ]),
            ProductModel.distinct('category'),
        ]);

        const invByProduct = new Map();
        for (const item of inventoryItems) {
            const pid = String(item.productId);
            const list = invByProduct.get(pid) ?? [];
            list.push(item);
            invByProduct.set(pid, list);
        }

        const priceMap = new Map(recentPrices.map((r) => [String(r._id), r.prices]));
        const forecastMap = new Map(latestForecasts.map((f) => [String(f._id), f]));

        const enriched = allProducts.map((product) => {
            const id = String(product._id);
            const items = invByProduct.get(id) ?? [];
            const totalAvailableQty = items.reduce((sum, item) => sum + item.availableQty, 0);
            const totalReservedQty = items.reduce((sum, item) => sum + item.reservedQty, 0);
            const overallStatus = computeAvailabilityStatus(totalAvailableQty, product.reorderLevel);

            const prices = priceMap.get(id) ?? [];
            const latestPrice = prices[0]?.price ?? null;
            const previousPrice = prices[1]?.price ?? null;
            const priceChangePct = latestPrice !== null && previousPrice && previousPrice > 0
                ? Number((((latestPrice - previousPrice) / previousPrice) * 100).toFixed(2))
                : 0;

            const latestForecast = forecastMap.get(id);

            return {
                id,
                sku: product.sku,
                name: product.name,
                category: product.category,
                unit: product.unit,
                reorderLevel: product.reorderLevel,
                targetSafetyStock: product.targetSafetyStock,
                createdAt: product.createdAt,
                updatedAt: product.updatedAt,
                totalAvailableQty: Number(totalAvailableQty.toFixed(2)),
                totalReservedQty: Number(totalReservedQty.toFixed(2)),
                availabilityStatus: overallStatus,
                supplierCount: items.length,
                latestPrice,
                priceChangePct,
                latestRecommendation: latestForecast?.recommendation ?? null,
                inventoryItems: items.map((item) => {
                    const sup = item.supplierId;
                    return {
                        id: String(item._id),
                        productId: id,
                        supplierId: String(sup?._id ?? item.supplierId),
                        availableQty: item.availableQty,
                        reservedQty: item.reservedQty,
                        unitCost: item.unitCost,
                        availabilityStatus: item.availabilityStatus,
                        lastRestockedAt: item.lastRestockedAt,
                        updatedAt: item.updatedAt,
                        supplier: sup
                            ? {
                                id: String(sup._id),
                                name: sup.name,
                                region: sup.region,
                                reliabilityScore: sup.reliabilityScore,
                            }
                            : null,
                    };
                }),
            };
        });

        const filteredByStatus = query.status
            ? enriched.filter((p) => p.availabilityStatus === query.status)
            : enriched;

        const total = filteredByStatus.length;
        const start = (query.page - 1) * query.limit;
        const items = filteredByStatus.slice(start, start + query.limit);

        return {
            items,
            categories: [...categories].sort((a, b) => a.localeCompare(b)),
            meta: buildPaginationMeta(query.page, query.limit, total),
        };
    },

    async getById(id) {
        const product = await ProductModel.findById(id).lean();
        if (!product) {
            throw ApiError.notFound('Product not found');
        }

        const [inventoryItems, priceHistory, priceForecasts] = await Promise.all([
            InventoryItemModel.find({ productId: id })
                .sort({ availableQty: -1 })
                .populate('supplierId')
                .lean(),
            PriceHistoryModel.find({ productId: id })
                .sort({ recordedAt: -1 })
                .limit(30)
                .populate('supplierId', 'name')
                .lean(),
            PriceForecastModel.find({ productId: id }).sort({ targetDate: 1 }).limit(30).lean(),
        ]);

        const totalAvailableQty = inventoryItems.reduce((sum, item) => sum + item.availableQty, 0);
        const totalReservedQty = inventoryItems.reduce((sum, item) => sum + item.reservedQty, 0);

        return {
            id: String(product._id),
            sku: product.sku,
            name: product.name,
            category: product.category,
            unit: product.unit,
            reorderLevel: product.reorderLevel,
            targetSafetyStock: product.targetSafetyStock,
            createdAt: product.createdAt,
            updatedAt: product.updatedAt,
            totalAvailableQty: Number(totalAvailableQty.toFixed(2)),
            totalReservedQty: Number(totalReservedQty.toFixed(2)),
            availabilityStatus: computeAvailabilityStatus(totalAvailableQty, product.reorderLevel),
            inventoryItems: inventoryItems.map((item) => {
                const sup = item.supplierId;
                return {
                    id: String(item._id),
                    productId: id,
                    supplierId: String(sup?._id ?? item.supplierId),
                    availableQty: item.availableQty,
                    reservedQty: item.reservedQty,
                    unitCost: item.unitCost,
                    availabilityStatus: item.availabilityStatus,
                    lastRestockedAt: item.lastRestockedAt,
                    updatedAt: item.updatedAt,
                    supplier: sup ? { ...sup, id: String(sup._id) } : null,
                };
            }),
            priceHistory: priceHistory.map((p) => {
                const sup = p.supplierId;
                return {
                    id: String(p._id),
                    productId: id,
                    supplierId: sup ? String(sup._id) : null,
                    price: p.price,
                    currency: p.currency,
                    sourceType: p.sourceType,
                    recordedAt: p.recordedAt,
                    supplier: sup ? { id: String(sup._id), name: sup.name } : null,
                };
            }),
            priceForecasts: priceForecasts.map((f) => ({
                id: String(f._id),
                productId: id,
                horizonDays: f.horizonDays,
                targetDate: f.targetDate,
                predictedPrice: f.predictedPrice,
                lowerBound: f.lowerBound,
                upperBound: f.upperBound,
                modelName: f.modelName,
                modelVersion: f.modelVersion,
                mape: f.mape,
                recommendation: f.recommendation,
                createdAt: f.createdAt,
            })),
        };
    },

    async create(input, actorId) {
        const created = await runInTransaction(async (session) => {
            const [product] = await ProductModel.create([input], { session });
            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'PRODUCT_CREATED',
                    entityType: 'Product',
                    entityId: String(product._id),
                    metadataJson: { sku: product.sku, name: product.name, category: product.category },
                },
            ], { session });
            return product.toJSON();
        });
        cache.invalidatePrefix('dashboard:');
        cache.invalidatePrefix('inventory:');
        return created;
    },

    async update(id, input, actorId) {
        const updatedProduct = await runInTransaction(async (session) => {
            const existing = await ProductModel.findById(id).session(session);
            if (!existing) {
                throw ApiError.notFound('Product not found');
            }

            const prevReorderLevel = existing.reorderLevel;
            const updated = await ProductModel.findByIdAndUpdate(id, { $set: input }, { new: true, runValidators: true, session });
            if (!updated) {
                throw ApiError.notFound('Product not found');
            }

            if (input.reorderLevel !== undefined && input.reorderLevel !== prevReorderLevel) {
                const items = await InventoryItemModel.find({ productId: id }).session(session);
                for (const item of items) {
                    const nextStatus = computeAvailabilityStatus(item.availableQty, updated.reorderLevel);
                    if (nextStatus !== item.availabilityStatus) {
                        await InventoryItemModel.updateOne({ _id: item._id }, { $set: { availabilityStatus: nextStatus } }, { session });
                    }
                }
            }

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'PRODUCT_UPDATED',
                    entityType: 'Product',
                    entityId: id,
                    metadataJson: input,
                },
            ], { session });

            return updated.toJSON();
        });

        cache.invalidatePrefix('dashboard:');
        cache.invalidatePrefix('inventory:');
        return updatedProduct;
    },

    async remove(id, actorId) {
        const deleted = await runInTransaction(async (session) => {
            const existing = await ProductModel.findById(id).session(session);
            if (!existing) {
                throw ApiError.notFound('Product not found');
            }

            await ProductModel.deleteOne({ _id: id }, { session });
            await InventoryItemModel.deleteMany({ productId: id }, { session });
            await InventoryMovementModel.deleteMany({ productId: id }, { session });
            await PriceHistoryModel.deleteMany({ productId: id }, { session });
            await PriceForecastModel.deleteMany({ productId: id }, { session });
            await MlModelRegistryModel.deleteMany({ productId: id }, { session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'PRODUCT_DELETED',
                    entityType: 'Product',
                    entityId: id,
                    metadataJson: { sku: existing.sku, name: existing.name },
                },
            ], { session });

            return { id };
        });

        cache.invalidatePrefix('dashboard:');
        cache.invalidatePrefix('inventory:');
        cache.invalidatePrefix('prices:');
        return deleted;
    },
};
