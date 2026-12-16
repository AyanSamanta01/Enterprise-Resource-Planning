import { InventoryItemModel } from '../../models/InventoryItem.js';
import { PriceForecastModel } from '../../models/PriceForecast.js';
import { toCsv } from '../../utils/csv.js';

export const reportsService = {
    async inventoryCsv() {
        const items = await InventoryItemModel.find()
            .populate('productId', 'sku name category unit reorderLevel targetSafetyStock')
            .populate('supplierId', 'name region')
            .lean();

        items.sort((a, b) => {
            const pA = a.productId?.name ?? '';
            const pB = b.productId?.name ?? '';
            if (pA !== pB)
                return pA.localeCompare(pB);
            const sA = a.supplierId?.name ?? '';
            const sB = b.supplierId?.name ?? '';
            return sA.localeCompare(sB);
        });

        const headers = [
            'SKU',
            'Product Name',
            'Category',
            'Unit',
            'Supplier',
            'Supplier Region',
            'Available Qty',
            'Reserved Qty',
            'Unit Cost (INR)',
            'Reorder Level',
            'Target Safety Stock',
            'Availability Status',
            'Last Restocked At',
            'Updated At',
        ];

        const rows = items.map((item) => {
            const product = item.productId;
            const supplier = item.supplierId;
            return [
                product?.sku ?? '',
                product?.name ?? '',
                product?.category ?? '',
                product?.unit ?? '',
                supplier?.name ?? '',
                supplier?.region ?? '',
                item.availableQty,
                item.reservedQty,
                item.unitCost,
                product?.reorderLevel ?? 0,
                product?.targetSafetyStock ?? 0,
                item.availabilityStatus,
                item.lastRestockedAt ? new Date(item.lastRestockedAt).toISOString() : '',
                item.updatedAt ? new Date(item.updatedAt).toISOString() : '',
            ];
        });

        return toCsv(headers, rows);
    },

    async forecastsCsv() {
        const forecasts = await PriceForecastModel.find()
            .populate('productId', 'sku name category')
            .sort({ targetDate: 1 })
            .lean();

        forecasts.sort((a, b) => {
            const pA = a.productId?.name ?? '';
            const pB = b.productId?.name ?? '';
            if (pA !== pB)
                return pA.localeCompare(pB);
            return new Date(a.targetDate).getTime() - new Date(b.targetDate).getTime();
        });

        const headers = [
            'SKU',
            'Product Name',
            'Category',
            'Horizon Days',
            'Target Date',
            'Predicted Price (INR)',
            'Lower Bound (INR)',
            'Upper Bound (INR)',
            'Model Name',
            'Model Version',
            'MAPE (%)',
            'Recommendation',
            'Generated At',
        ];

        const rows = forecasts.map((f) => {
            const product = f.productId;
            return [
                product?.sku ?? '',
                product?.name ?? '',
                product?.category ?? '',
                f.horizonDays,
                new Date(f.targetDate).toISOString().slice(0, 10),
                f.predictedPrice,
                f.lowerBound,
                f.upperBound,
                f.modelName,
                f.modelVersion,
                f.mape,
                f.recommendation,
                new Date(f.createdAt).toISOString(),
            ];
        });

        return toCsv(headers, rows);
    },
};
