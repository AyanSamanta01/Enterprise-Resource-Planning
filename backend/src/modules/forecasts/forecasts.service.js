import { runInTransaction } from '../../config/db.js';
import { logger } from '../../config/logger.js';
import { mlClient, } from '../../config/mlClient.js';
import { AuditLogModel } from '../../models/AuditLog.js';
import { InventoryItemModel } from '../../models/InventoryItem.js';
import { MlModelRegistryModel } from '../../models/MlModelRegistry.js';
import { PriceForecastModel } from '../../models/PriceForecast.js';
import { PriceHistoryModel } from '../../models/PriceHistory.js';
import { ProductModel } from '../../models/Product.js';
import { Recommendation } from '../../constants/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { cache } from '../../utils/cache.js';

function computeRecommendation(currentPrice, predictedMean, mape) {
    if (currentPrice <= 0) {
        return {
            recommendation: Recommendation.HOLD,
            reason: 'Insufficient baseline price to emit a directional signal.',
        };
    }
    const pctDiff = ((predictedMean - currentPrice) / currentPrice) * 100;
    const threshold = Math.max(3.0, mape * 0.5);

    if (pctDiff >= threshold) {
        return {
            recommendation: Recommendation.BUY_NOW,
            reason: `Predicted average price is +${pctDiff.toFixed(2)}% above current price (exceeds ${threshold.toFixed(1)}% threshold). Buying earlier locks in lower cost.`,
        };
    }
    if (pctDiff <= -threshold) {
        return {
            recommendation: Recommendation.WAIT,
            reason: `Predicted average price is ${pctDiff.toFixed(2)}% below current price (exceeds -${threshold.toFixed(1)}% threshold). Deferring procurement may lower cost.`,
        };
    }
    return {
        recommendation: Recommendation.HOLD,
        reason: `Expected price movement (${pctDiff >= 0 ? '+' : ''}${pctDiff.toFixed(2)}%) lies within normal volatility band (±${threshold.toFixed(1)}%).`,
    };
}

/**
 * Deterministic statistical fallback used only when the Python ML service is unavailable.
 */
function buildStatisticalFallbackForecast(productId, horizonDays, series) {
    const dailyMap = new Map();
    for (const pt of series) {
        const day = pt.recorded_at.slice(0, 10);
        const list = dailyMap.get(day) ?? [];
        list.push(pt.price);
        dailyMap.set(day, list);
    }

    const dailyPoints = Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, vals]) => ({
        day,
        price: vals.reduce((s, v) => s + v, 0) / vals.length,
    }));

    const currentPrice = dailyPoints[dailyPoints.length - 1].price;
    const window = dailyPoints.slice(-14);
    const first = window[0].price;
    const dailySlope = window.length > 1 ? (currentPrice - first) / (window.length - 1) : 0;

    let sqDiffSum = 0;
    for (let i = 1; i < window.length; i += 1) {
        const diff = window[i].price - window[i - 1].price;
        sqDiffSum += diff * diff;
    }
    const sigma = window.length > 1
        ? Math.max(currentPrice * 0.012, Math.sqrt(sqDiffSum / (window.length - 1)))
        : currentPrice * 0.02;

    const lastDate = new Date(`${dailyPoints[dailyPoints.length - 1].day}T00:00:00.000Z`);
    const forecasts = [];

    for (let h = 1; h <= horizonDays; h += 1) {
        const target = new Date(lastDate);
        target.setUTCDate(target.getUTCDate() + h);
        const damping = Math.pow(0.92, h - 1);
        const predicted = Math.max(1, currentPrice + dailySlope * h * damping);
        const band = 1.28 * sigma * Math.sqrt(h);

        forecasts.push({
            target_date: target.toISOString().slice(0, 10),
            predicted_price: Number(predicted.toFixed(2)),
            lower_bound: Number(Math.max(1, predicted - band).toFixed(2)),
            upper_bound: Number((predicted + band).toFixed(2)),
        });
    }

    const predictedMean = forecasts.reduce((s, f) => s + f.predicted_price, 0) / forecasts.length;
    const predictedEnd = forecasts[forecasts.length - 1].predicted_price;
    const estimatedMape = Number(((sigma / currentPrice) * 100).toFixed(2));
    const rec = computeRecommendation(currentPrice, predictedMean, estimatedMape);

    return {
        product_id: productId,
        horizon_days: horizonDays,
        model_name: 'NODE_EWMA_TREND_FALLBACK',
        model_version: 'fallback-v1',
        metrics: {
            mae: Number((sigma * 0.8).toFixed(2)),
            rmse: Number(sigma.toFixed(2)),
            mape: estimatedMape,
            directional_accuracy: 50,
            sample_count: dailyPoints.length,
        },
        current_price: Number(currentPrice.toFixed(2)),
        predicted_end_price: Number(predictedEnd.toFixed(2)),
        predicted_mean_price: Number(predictedMean.toFixed(2)),
        recommendation: rec.recommendation,
        recommendation_reason: rec.reason,
        forecasts,
    };
}

async function loadProductMlPayload(productId) {
    const [product, inventoryItems, priceHistory] = await Promise.all([
        ProductModel.findById(productId).lean(),
        InventoryItemModel.find({ productId }).lean(),
        PriceHistoryModel.find({ productId })
            .sort({ recordedAt: 1 })
            .select('recordedAt price supplierId')
            .lean(),
    ]);

    if (!product) {
        throw ApiError.notFound('Product not found');
    }

    const availableQty = inventoryItems.reduce((s, i) => s + i.availableQty, 0);
    const inventoryContext = {
        available_qty: availableQty,
        reorder_level: product.reorderLevel,
        supplier_count: inventoryItems.length,
    };

    const series = priceHistory.map((p) => ({
        recorded_at: new Date(p.recordedAt).toISOString(),
        price: p.price,
        supplier_id: p.supplierId ? String(p.supplierId) : null,
    }));

    return {
        product: { ...product, id: String(product._id) },
        series,
        inventoryContext,
    };
}

export const forecastsService = {
    async listModelRegistry() {
        const models = await MlModelRegistryModel.find()
            .sort({ trainedAt: -1 })
            .populate('productId', 'sku name category')
            .lean();

        return models.map((m) => {
            const prod = m.productId;
            return {
                id: String(m._id),
                productId: String(prod?._id ?? m.productId),
                product: prod
                    ? { id: String(prod._id), sku: prod.sku, name: prod.name, category: prod.category }
                    : null,
                status: m.status,
                modelName: m.modelName,
                modelVersion: m.modelVersion,
                artifactPath: m.artifactPath,
                metrics: m.metrics,
                trainedAt: m.trainedAt,
            };
        });
    },

    async trainModels(productId, actorId) {
        const products = await ProductModel.find(productId ? { _id: productId } : {}).lean();

        if (productId && products.length === 0) {
            throw ApiError.notFound('Product not found');
        }

        const productIds = products.map((p) => p._id);
        const [allItems, allPrices] = await Promise.all([
            InventoryItemModel.find({ productId: { $in: productIds } }).lean(),
            PriceHistoryModel.find({ productId: { $in: productIds } })
                .sort({ recordedAt: 1 })
                .select('productId recordedAt price supplierId')
                .lean(),
        ]);

        const itemsByProduct = new Map();
        for (const item of allItems) {
            const pid = String(item.productId);
            const list = itemsByProduct.get(pid) ?? [];
            list.push(item);
            itemsByProduct.set(pid, list);
        }

        const pricesByProduct = new Map();
        for (const pt of allPrices) {
            const pid = String(pt.productId);
            const list = pricesByProduct.get(pid) ?? [];
            list.push(pt);
            pricesByProduct.set(pid, list);
        }

        const payload = products
            .filter((p) => (pricesByProduct.get(String(p._id))?.length ?? 0) >= 2)
            .map((p) => {
            const pid = String(p._id);
            const items = itemsByProduct.get(pid) ?? [];
            const history = pricesByProduct.get(pid) ?? [];
            return {
                product_id: pid,
                product_name: p.name,
                series: history.map((pt) => ({
                    recorded_at: new Date(pt.recordedAt).toISOString(),
                    price: pt.price,
                    supplier_id: pt.supplierId ? String(pt.supplierId) : null,
                })),
                inventory_context: {
                    available_qty: items.reduce((s, i) => s + i.availableQty, 0),
                    reorder_level: p.reorderLevel,
                    supplier_count: items.length,
                },
            };
        });

        if (payload.length === 0) {
            throw ApiError.badRequest('Not enough price history data to train models (minimum 2 price points per product).');
        }

        const mlResult = await mlClient.train(payload);
        const nameMap = new Map(products.map((p) => [String(p._id), p.name]));

        await runInTransaction(async (session) => {
            for (const r of mlResult.results) {
                await MlModelRegistryModel.findOneAndUpdate({ productId: r.product_id }, {
                    $set: {
                        productName: nameMap.get(r.product_id),
                        status: r.status,
                        modelName: r.model_name,
                        modelVersion: r.model_version,
                        artifactPath: r.status === 'TRAINED'
                            ? `ml-service/artifacts/${r.product_id}.joblib`
                            : 'statistical-fallback',
                        metrics: {
                            mae: r.metrics.mae,
                            rmse: r.metrics.rmse,
                            mape: r.metrics.mape,
                            directionalAccuracy: r.metrics.directional_accuracy,
                            baselineMape: r.metrics.baseline_mape,
                            sampleCount: r.metrics.sample_count,
                        },
                        trainedAt: new Date(),
                    },
                }, { upsert: true, new: true, session });
            }

            await AuditLogModel.create([
                {
                    userId: actorId ?? null,
                    action: 'ML_MODELS_TRAINED',
                    entityType: 'PriceForecast',
                    entityId: productId ?? 'ALL_PRODUCTS',
                    metadataJson: {
                        trainedCount: mlResult.results.length,
                        results: mlResult.results.map((r) => ({
                            productId: r.product_id,
                            status: r.status,
                            model: r.model_name,
                            mape: r.metrics.mape,
                        })),
                    },
                },
            ], { session });
        });

        return mlResult;
    },

    async generateForecast(productId, horizonDays, actorId) {
        const { product, series, inventoryContext } = await loadProductMlPayload(productId);

        if (series.length < 2) {
            throw ApiError.badRequest(`Product ${product.name} requires at least 2 historical price records before forecasting.`);
        }

        let prediction;
        let usedFallback = false;

        try {
            prediction = await mlClient.predict({
                product_id: productId,
                horizon_days: horizonDays,
                series,
                inventory_context: inventoryContext,
            });
        }
        catch (err) {
            logger.warn('ML service unavailable; using statistical fallback forecaster', {
                productId,
                error: err instanceof Error ? err.message : String(err),
            });
            prediction = buildStatisticalFallbackForecast(productId, horizonDays, series);
            usedFallback = true;
        }

        const saved = await runInTransaction(async (session) => {
            await PriceForecastModel.deleteMany({ productId, horizonDays }, { session });

            const createdRows = await PriceForecastModel.insertMany(prediction.forecasts.map((point) => ({
                productId,
                horizonDays,
                targetDate: new Date(`${point.target_date}T00:00:00.000Z`),
                predictedPrice: point.predicted_price,
                lowerBound: point.lower_bound,
                upperBound: point.upper_bound,
                modelName: prediction.model_name,
                modelVersion: prediction.model_version,
                mape: prediction.metrics.mape,
                recommendation: prediction.recommendation,
            })), { session });

            await MlModelRegistryModel.findOneAndUpdate({ productId }, {
                $set: {
                    productName: product.name,
                    status: usedFallback || prediction.model_version.includes('fallback') ? 'FALLBACK' : 'TRAINED',
                    modelName: prediction.model_name,
                    modelVersion: prediction.model_version,
                    artifactPath: usedFallback
                        ? 'node-ewma-fallback'
                        : `ml-service/artifacts/${productId}.joblib`,
                    metrics: {
                        mae: prediction.metrics.mae,
                        rmse: prediction.metrics.rmse,
                        mape: prediction.metrics.mape,
                        directionalAccuracy: prediction.metrics.directional_accuracy,
                        baselineMape: prediction.metrics.baseline_mape,
                        sampleCount: prediction.metrics.sample_count,
                    },
                    trainedAt: new Date(),
                },
            }, { upsert: true, session });

            await AuditLogModel.create([
                {
                    userId: actorId ?? null,
                    action: 'FORECAST_GENERATED',
                    entityType: 'PriceForecast',
                    entityId: productId,
                    metadataJson: {
                        horizonDays,
                        modelName: prediction.model_name,
                        mape: prediction.metrics.mape,
                        recommendation: prediction.recommendation,
                        usedFallback,
                    },
                },
            ], { session });

            return createdRows.map((row) => ({
                id: String(row._id),
                productId,
                horizonDays: row.horizonDays,
                targetDate: row.targetDate,
                predictedPrice: row.predictedPrice,
                lowerBound: row.lowerBound,
                upperBound: row.upperBound,
                modelName: row.modelName,
                modelVersion: row.modelVersion,
                mape: row.mape,
                recommendation: row.recommendation,
                createdAt: row.createdAt,
            }));
        });

        cache.invalidatePrefix('dashboard:');

        return {
            product: {
                id: product.id,
                sku: product.sku,
                name: product.name,
                category: product.category,
                unit: product.unit,
            },
            usedFallback,
            horizonDays,
            modelName: prediction.model_name,
            modelVersion: prediction.model_version,
            metrics: prediction.metrics,
            currentPrice: prediction.current_price,
            predictedEndPrice: prediction.predicted_end_price,
            predictedMeanPrice: prediction.predicted_mean_price,
            recommendation: prediction.recommendation,
            recommendationReason: prediction.recommendation_reason,
            forecasts: saved,
        };
    },

    async getLatest(productId, horizonDays) {
        const product = await ProductModel.findById(productId).lean();
        if (!product) {
            throw ApiError.notFound('Product not found');
        }

        const since = new Date();
        since.setDate(since.getDate() - 90);

        const [history, storedForecasts] = await Promise.all([
            PriceHistoryModel.find({ productId, recordedAt: { $gte: since } })
                .sort({ recordedAt: 1 })
                .select('price currency recordedAt sourceType')
                .lean(),
            PriceForecastModel.find({ productId, horizonDays }).sort({ targetDate: 1 }).lean(),
        ]);

        const currentPrice = history.length ? history[history.length - 1].price : null;
        const predictedEndPrice = storedForecasts.length
            ? storedForecasts[storedForecasts.length - 1].predictedPrice
            : null;
        const predictedMeanPrice = storedForecasts.length
            ? Number((storedForecasts.reduce((s, f) => s + f.predictedPrice, 0) /
                storedForecasts.length).toFixed(2))
            : null;

        const latestMeta = storedForecasts[0] ?? null;
        const recSummary = currentPrice && predictedMeanPrice && latestMeta
            ? computeRecommendation(currentPrice, predictedMeanPrice, latestMeta.mape)
            : null;

        return {
            product: {
                id: String(product._id),
                sku: product.sku,
                name: product.name,
                category: product.category,
                unit: product.unit,
            },
            horizonDays,
            hasForecast: storedForecasts.length > 0,
            modelName: latestMeta?.modelName ?? null,
            modelVersion: latestMeta?.modelVersion ?? null,
            mape: latestMeta?.mape ?? null,
            generatedAt: latestMeta?.createdAt ?? null,
            currentPrice,
            predictedEndPrice,
            predictedMeanPrice,
            recommendation: latestMeta?.recommendation ?? null,
            recommendationReason: recSummary?.reason ?? null,
            history: history.map((h) => ({
                id: String(h._id),
                price: h.price,
                currency: h.currency,
                recordedAt: h.recordedAt,
                sourceType: h.sourceType,
            })),
            forecasts: storedForecasts.map((f) => ({
                id: String(f._id),
                productId,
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

    async getAccuracy(productId, horizonDays) {
        const [product, storedForecasts, registry] = await Promise.all([
            ProductModel.findById(productId).lean(),
            PriceForecastModel.find({ productId, horizonDays }).sort({ targetDate: 1 }).lean(),
            MlModelRegistryModel.findOne({ productId }).lean(),
        ]);

        if (!product) {
            throw ApiError.notFound('Product not found');
        }

        const trainedMape = registry?.metrics?.mape ?? storedForecasts[0]?.mape ?? null;
        if (storedForecasts.length === 0) {
            return {
                productId,
                horizonDays,
                trainedMape,
                realizedMae: null,
                realizedMape: null,
                overlapCount: 0,
                driftStatus: 'AWAITING_FORECAST',
                points: [],
            };
        }

        const minDate = new Date(storedForecasts[0].targetDate);
        minDate.setUTCHours(0, 0, 0, 0);
        const maxDate = new Date(storedForecasts[storedForecasts.length - 1].targetDate);
        maxDate.setUTCHours(23, 59, 59, 999);

        const actualRows = await PriceHistoryModel.find({
            productId,
            recordedAt: { $gte: minDate, $lte: maxDate },
        })
            .sort({ recordedAt: 1 })
            .select('price recordedAt')
            .lean();

        const actualByDay = new Map();
        for (const row of actualRows) {
            const day = new Date(row.recordedAt).toISOString().slice(0, 10);
            const bucket = actualByDay.get(day) ?? [];
            bucket.push(row.price);
            actualByDay.set(day, bucket);
        }

        const matchedPoints = [];
        for (const fc of storedForecasts) {
            const day = new Date(fc.targetDate).toISOString().slice(0, 10);
            const vals = actualByDay.get(day);
            if (!vals || vals.length === 0)
                continue;
            const actualPrice = Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2));
            const absErr = Math.abs(actualPrice - fc.predictedPrice);
            const pctErr = actualPrice > 0 ? Number(((absErr / actualPrice) * 100).toFixed(2)) : 0;
            matchedPoints.push({
                date: day,
                predictedPrice: fc.predictedPrice,
                actualPrice,
                lowerBound: fc.lowerBound,
                upperBound: fc.upperBound,
                errorPct: pctErr,
            });
        }

        if (matchedPoints.length === 0) {
            return {
                productId,
                horizonDays,
                trainedMape,
                realizedMae: null,
                realizedMape: null,
                overlapCount: 0,
                driftStatus: 'AWAITING_ACTUALS',
                points: [],
            };
        }

        const realizedMae = Number((matchedPoints.reduce((s, p) => s + Math.abs(p.actualPrice - p.predictedPrice), 0) / matchedPoints.length).toFixed(2));
        const realizedMape = Number((matchedPoints.reduce((s, p) => s + p.errorPct, 0) / matchedPoints.length).toFixed(2));
        const driftThreshold = trainedMape !== null ? Math.max(5, trainedMape * 1.6) : 8;
        const driftStatus = realizedMape > driftThreshold ? 'DRIFT_WARNING' : 'HEALTHY';

        return {
            productId,
            horizonDays,
            trainedMape,
            realizedMae,
            realizedMape,
            overlapCount: matchedPoints.length,
            driftStatus,
            points: matchedPoints,
        };
    },
};
