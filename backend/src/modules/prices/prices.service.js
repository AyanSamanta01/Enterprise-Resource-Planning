import { runInTransaction } from '../../config/db.js';
import { logger } from '../../config/logger.js';
import { AuditLogModel } from '../../models/AuditLog.js';
import { InventoryItemModel } from '../../models/InventoryItem.js';
import { PriceHistoryModel } from '../../models/PriceHistory.js';
import { ProductModel } from '../../models/Product.js';
import { SupplierModel } from '../../models/Supplier.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { cache } from '../../utils/cache.js';

export const pricesService = {
    async recordPrice(input, actorId) {
        const entry = await runInTransaction(async (session) => {
            const product = await ProductModel.findById(input.productId).session(session);
            if (!product)
                throw ApiError.notFound('Product not found');

            let supplierDoc = null;
            if (input.supplierId) {
                supplierDoc = await SupplierModel.findById(input.supplierId).session(session);
                if (!supplierDoc)
                    throw ApiError.notFound('Supplier not found');
            }

            const [globalMinDoc, supplierMinDoc] = await Promise.all([
                PriceHistoryModel.findOne({ productId: input.productId })
                    .sort({ price: 1 })
                    .select('price')
                    .session(session)
                    .lean(),
                input.supplierId
                    ? PriceHistoryModel.findOne({ productId: input.productId, supplierId: input.supplierId })
                        .sort({ price: 1 })
                        .select('price')
                        .session(session)
                        .lean()
                    : Promise.resolve(null),
            ]);

            const [created] = await PriceHistoryModel.create([
                {
                    productId: input.productId,
                    supplierId: input.supplierId ?? null,
                    price: Number(input.price.toFixed(2)),
                    currency: input.currency.toUpperCase(),
                    sourceType: input.sourceType,
                    recordedAt: input.recordedAt ?? new Date(),
                },
            ], { session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'MARKET_PRICE_LOGGED',
                    entityType: 'PriceHistory',
                    entityId: String(created._id),
                    metadataJson: {
                        productId: input.productId,
                        supplierId: input.supplierId ?? null,
                        price: created.price,
                        currency: created.currency,
                        sourceType: created.sourceType,
                    },
                },
            ], { session });

            return {
                id: String(created._id),
                productId: input.productId,
                supplierId: input.supplierId ?? null,
                price: created.price,
                currency: created.currency,
                sourceType: created.sourceType,
                recordedAt: created.recordedAt,
                product: {
                    id: String(product._id),
                    sku: product.sku,
                    name: product.name,
                    unit: product.unit,
                },
                supplier: supplierDoc
                    ? { id: String(supplierDoc._id), name: supplierDoc.name }
                    : null,
                _alertMeta: {
                    previousGlobalMin: globalMinDoc?.price ?? null,
                    previousSupplierMin: supplierMinDoc?.price ?? null,
                },
            };
        });

        cache.invalidatePrefix('prices:');
        cache.invalidatePrefix('dashboard:');

        const { _alertMeta, ...publicEntry } = entry;
        try {
            await notificationsService.evaluatePriceAlertsForEntries([{
                productId: publicEntry.productId,
                supplierId: publicEntry.supplierId,
                supplierName: publicEntry.supplier?.name ?? null,
                price: publicEntry.price,
                currency: publicEntry.currency,
                previousGlobalMin: _alertMeta?.previousGlobalMin ?? null,
                previousSupplierMin: _alertMeta?.previousSupplierMin ?? null,
            }]);
        }
        catch (err) {
            logger.warn('Price alert evaluation failed after recordPrice', {
                productId: publicEntry.productId,
                error: err instanceof Error ? err.message : String(err),
            });
        }

        return publicEntry;
    },

    async bulkIngest(entries, actorId) {
        const result = await runInTransaction(async (session) => {
            const productIds = Array.from(new Set(entries.map((e) => e.productId)));
            const supplierIds = Array.from(new Set(entries.map((e) => e.supplierId).filter((s) => Boolean(s))));

            const existingProducts = await ProductModel.find({ _id: { $in: productIds } })
                .select('_id')
                .session(session)
                .lean();

            const existingSuppliers = supplierIds.length
                ? await SupplierModel.find({ _id: { $in: supplierIds } })
                    .select('_id')
                    .session(session)
                    .lean()
                : [];

            if (existingProducts.length !== productIds.length) {
                throw ApiError.badRequest('One or more productId values do not exist');
            }
            if (existingSuppliers.length !== supplierIds.length) {
                throw ApiError.badRequest('One or more supplierId values do not exist');
            }

            const existingMinRows = await PriceHistoryModel.find({ productId: { $in: productIds } })
                .select('productId supplierId price')
                .session(session)
                .lean();

            const globalMinMap = new Map();
            const supplierMinMap = new Map();
            for (const row of existingMinRows) {
                const pid = String(row.productId);
                const prevG = globalMinMap.get(pid);
                if (prevG === undefined || row.price < prevG)
                    globalMinMap.set(pid, row.price);
                if (row.supplierId) {
                    const key = `${pid}:${String(row.supplierId)}`;
                    const prevS = supplierMinMap.get(key);
                    if (prevS === undefined || row.price < prevS)
                        supplierMinMap.set(key, row.price);
                }
            }

            const docs = await PriceHistoryModel.insertMany(entries.map((e) => ({
                productId: e.productId,
                supplierId: e.supplierId ?? null,
                price: Number(e.price.toFixed(2)),
                currency: e.currency.toUpperCase(),
                sourceType: e.sourceType,
                recordedAt: e.recordedAt ?? new Date(),
            })), { session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'MARKET_PRICES_BULK_INGESTED',
                    entityType: 'PriceHistory',
                    entityId: productIds.join(','),
                    metadataJson: { insertedCount: docs.length, productCount: productIds.length },
                },
            ], { session });

            return {
                insertedCount: docs.length,
                _alertEntries: entries.map((e) => {
                    const pid = String(e.productId);
                    const sid = e.supplierId ? String(e.supplierId) : null;
                    return {
                        productId: pid,
                        supplierId: sid,
                        price: Number(e.price.toFixed(2)),
                        currency: e.currency.toUpperCase(),
                        previousGlobalMin: globalMinMap.get(pid) ?? null,
                        previousSupplierMin: sid ? (supplierMinMap.get(`${pid}:${sid}`) ?? null) : null,
                    };
                }),
            };
        });

        cache.invalidatePrefix('prices:');
        cache.invalidatePrefix('dashboard:');

        try {
            if (result._alertEntries?.length) {
                await notificationsService.evaluatePriceAlertsForEntries(result._alertEntries);
            }
        }
        catch (err) {
            logger.warn('Price alert evaluation failed after bulkIngest', {
                error: err instanceof Error ? err.message : String(err),
            });
        }

        return { insertedCount: result.insertedCount };
    },

    async getHistory(productId, days, supplierId) {
        const product = await ProductModel.findById(productId).lean();
        if (!product)
            throw ApiError.notFound('Product not found');

        const since = new Date();
        since.setDate(since.getDate() - days);

        const filter = {
            productId,
            recordedAt: { $gte: since },
            ...(supplierId ? { supplierId } : {}),
        };

        const rows = await PriceHistoryModel.find(filter)
            .sort({ recordedAt: 1 })
            .populate('supplierId', 'name region')
            .lean();

        const prices = rows.map((r) => r.price);
        const currentPrice = prices.length ? prices[prices.length - 1] : null;
        const firstPrice = prices.length ? prices[0] : null;
        const minPrice = prices.length ? Math.min(...prices) : null;
        const maxPrice = prices.length ? Math.max(...prices) : null;
        const avgPrice = prices.length
            ? Number((prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(2))
            : null;
        const periodChangePct = currentPrice !== null && firstPrice !== null && firstPrice > 0
            ? Number((((currentPrice - firstPrice) / firstPrice) * 100).toFixed(2))
            : 0;

        return {
            product: {
                id: String(product._id),
                sku: product.sku,
                name: product.name,
                category: product.category,
                unit: product.unit,
            },
            analytics: {
                count: rows.length,
                currentPrice,
                minPrice,
                maxPrice,
                avgPrice,
                periodChangePct,
            },
            history: rows.map((r) => {
                const sup = r.supplierId;
                return {
                    id: String(r._id),
                    productId,
                    supplierId: sup ? String(sup._id) : null,
                    price: r.price,
                    currency: r.currency,
                    sourceType: r.sourceType,
                    recordedAt: r.recordedAt,
                    supplier: sup ? { id: String(sup._id), name: sup.name, region: sup.region } : null,
                };
            }),
        };
    },

    async compareVendors(productId) {
        const product = await ProductModel.findById(productId).lean();
        if (!product)
            throw ApiError.notFound('Product not found');

        const [suppliers, inventoryItems, latestVendorPrices] = await Promise.all([
            SupplierModel.find().sort({ name: 1 }).lean(),
            InventoryItemModel.find({ productId }).lean(),
            PriceHistoryModel.find({ productId, supplierId: { $ne: null } })
                .sort({ recordedAt: -1 })
                .lean(),
        ]);

        const latestBySupplier = new Map();
        for (const row of latestVendorPrices) {
            if (row.supplierId) {
                const sid = String(row.supplierId);
                if (!latestBySupplier.has(sid)) {
                    latestBySupplier.set(sid, row);
                }
            }
        }

        const inventoryBySupplier = new Map(inventoryItems.map((item) => [String(item.supplierId), item]));

        const vendors = suppliers
            .map((supplier) => {
            const sid = String(supplier._id);
            const priceRecord = latestBySupplier.get(sid);
            const invRecord = inventoryBySupplier.get(sid);
            if (!priceRecord && !invRecord)
                return null;

            const currentPrice = priceRecord?.price ?? invRecord?.unitCost ?? null;
            return {
                supplierId: sid,
                supplierName: supplier.name,
                region: supplier.region,
                contactEmail: supplier.contactEmail,
                phone: supplier.phone,
                reliabilityScore: supplier.reliabilityScore,
                quotedPrice: currentPrice,
                currency: priceRecord?.currency ?? 'INR',
                sourceType: priceRecord?.sourceType ?? 'INVENTORY_UNIT_COST',
                priceRecordedAt: priceRecord?.recordedAt ?? invRecord?.updatedAt ?? null,
                availableQty: invRecord?.availableQty ?? 0,
                reservedQty: invRecord?.reservedQty ?? 0,
                availabilityStatus: invRecord?.availabilityStatus ?? 'OUT_OF_STOCK',
            };
        })
            .filter((v) => v !== null)
            .sort((a, b) => (a.quotedPrice ?? Number.MAX_SAFE_INTEGER) -
            (b.quotedPrice ?? Number.MAX_SAFE_INTEGER));

        const quotedPrices = vendors
            .map((v) => v.quotedPrice)
            .filter((p) => p !== null);

        const lowestPrice = quotedPrices.length ? Math.min(...quotedPrices) : null;
        const highestPrice = quotedPrices.length ? Math.max(...quotedPrices) : null;

        return {
            product: {
                id: String(product._id),
                sku: product.sku,
                name: product.name,
                category: product.category,
                unit: product.unit,
            },
            summary: {
                vendorCount: vendors.length,
                lowestPrice,
                highestPrice,
                spreadAmount: lowestPrice !== null && highestPrice !== null
                    ? Number((highestPrice - lowestPrice).toFixed(2))
                    : 0,
                bestVendorId: vendors[0]?.supplierId ?? null,
            },
            vendors,
        };
    },
};
