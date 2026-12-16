import { AuditLogModel } from '../../models/AuditLog.js';
import { InventoryItemModel } from '../../models/InventoryItem.js';
import { PriceForecastModel } from '../../models/PriceForecast.js';
import { PriceHistoryModel } from '../../models/PriceHistory.js';
import { ProductModel } from '../../models/Product.js';
import { SupplierModel } from '../../models/Supplier.js';
import { AvailabilityStatus } from '../../constants/enums.js';
import { computeAvailabilityStatus } from '../../utils/availability.js';
import { cache } from '../../utils/cache.js';

export const dashboardService = {
    async getKpis() {
        return cache.getOrSet('dashboard:kpis', async () => {
            const [products, allItems, suppliersCount, pricePointsCount, recentLogs] = await Promise.all([
                ProductModel.find().sort({ name: 1 }).lean(),
                InventoryItemModel.find().lean(),
                SupplierModel.countDocuments(),
                PriceHistoryModel.countDocuments(),
                AuditLogModel.find()
                    .sort({ createdAt: -1 })
                    .limit(12)
                    .populate('userId', 'name role')
                    .lean(),
            ]);

            const productIds = products.map((p) => p._id);
            const [recentPrices, latestForecasts] = await Promise.all([
                PriceHistoryModel.aggregate([
                    { $match: { productId: { $in: productIds } } },
                    { $sort: { recordedAt: -1 } },
                    {
                        $group: {
                            _id: '$productId',
                            prices: { $push: { price: '$price', recordedAt: '$recordedAt' } },
                        },
                    },
                    { $project: { prices: { $slice: ['$prices', 2] } } },
                ]),
                PriceForecastModel.aggregate([
                    { $match: { productId: { $in: productIds } } },
                    { $sort: { createdAt: -1 } },
                    { $group: { _id: '$productId', recommendation: { $first: '$recommendation' } } },
                ]),
            ]);

            const itemsByProduct = new Map();
            for (const item of allItems) {
                const pid = String(item.productId);
                const list = itemsByProduct.get(pid) ?? [];
                list.push(item);
                itemsByProduct.set(pid, list);
            }

            const priceMap = new Map(recentPrices.map((r) => [String(r._id), r.prices]));
            const forecastMap = new Map(latestForecasts.map((f) => [String(f._id), f.recommendation]));

            let inStockCount = 0;
            let lowStockCount = 0;
            let outOfStockCount = 0;
            let totalInventoryValue = 0;

            const recommendationCounts = {
                BUY_NOW: 0,
                WAIT: 0,
                HOLD: 0,
            };

            const lowStockProducts = [];

            const priceMovers = [];

            for (const product of products) {
                const id = String(product._id);
                const items = itemsByProduct.get(id) ?? [];
                const totalQty = items.reduce((s, i) => s + i.availableQty, 0);
                const value = items.reduce((s, i) => s + i.availableQty * i.unitCost, 0);
                totalInventoryValue += value;

                const status = computeAvailabilityStatus(totalQty, product.reorderLevel);
                if (status === AvailabilityStatus.IN_STOCK)
                    inStockCount += 1;
                else if (status === AvailabilityStatus.LOW_STOCK)
                    lowStockCount += 1;
                else
                    outOfStockCount += 1;

                if (status !== AvailabilityStatus.IN_STOCK) {
                    lowStockProducts.push({
                        id,
                        sku: product.sku,
                        name: product.name,
                        unit: product.unit,
                        availableQty: Number(totalQty.toFixed(2)),
                        reorderLevel: product.reorderLevel,
                        status,
                    });
                }

                const latestRec = forecastMap.get(id) ?? null;
                if (latestRec) {
                    recommendationCounts[latestRec] += 1;
                }

                const prices = priceMap.get(id) ?? [];
                if (prices.length > 0) {
                    const latest = prices[0].price;
                    const prev = prices[1]?.price ?? latest;
                    const changePct = prev > 0 ? Number((((latest - prev) / prev) * 100).toFixed(2)) : 0;
                    priceMovers.push({
                        id,
                        sku: product.sku,
                        name: product.name,
                        latestPrice: latest,
                        changePct,
                        recommendation: latestRec,
                    });
                }
            }

            priceMovers.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));

            return {
                kpis: {
                    totalProducts: products.length,
                    inStockCount,
                    lowStockCount,
                    outOfStockCount,
                    suppliersCount,
                    pricePointsCount,
                    totalInventoryValue: Number(totalInventoryValue.toFixed(2)),
                    recommendationCounts,
                },
                lowStockProducts,
                topPriceMovers: priceMovers.slice(0, 6),
                recentAuditLogs: recentLogs.map((log) => {
                    const usr = log.userId;
                    return {
                        id: String(log._id),
                        userId: usr ? String(usr._id) : null,
                        action: log.action,
                        entityType: log.entityType,
                        entityId: log.entityId,
                        metadataJson: log.metadataJson,
                        createdAt: log.createdAt,
                        user: usr ? { id: String(usr._id), name: usr.name, role: usr.role } : null,
                    };
                }),
            };
        }, 20_000);
    },
};
