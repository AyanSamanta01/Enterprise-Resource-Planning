import { runInTransaction } from '../../config/db.js';
import { AuditLogModel } from '../../models/AuditLog.js';
import { InventoryItemModel } from '../../models/InventoryItem.js';
import { InventoryMovementModel } from '../../models/InventoryMovement.js';
import { PriceHistoryModel } from '../../models/PriceHistory.js';
import { SupplierModel } from '../../models/Supplier.js';
import { ApiError } from '../../utils/ApiError.js';
import { cache } from '../../utils/cache.js';

export const suppliersService = {
    async list() {
        return cache.getOrSet('suppliers:list', async () => {
            const [suppliers, invCounts, priceCounts] = await Promise.all([
                SupplierModel.find().sort({ name: 1 }).lean(),
                InventoryItemModel.aggregate([
                    { $group: { _id: '$supplierId', count: { $sum: 1 } } },
                ]),
                PriceHistoryModel.aggregate([
                    { $match: { supplierId: { $ne: null } } },
                    { $group: { _id: '$supplierId', count: { $sum: 1 } } },
                ]),
            ]);

            const invMap = new Map(invCounts.map((r) => [String(r._id), r.count]));
            const priceMap = new Map(priceCounts.map((r) => [String(r._id), r.count]));

            return suppliers.map((s) => {
                const id = String(s._id);
                return {
                    id,
                    name: s.name,
                    contactEmail: s.contactEmail,
                    phone: s.phone,
                    region: s.region,
                    reliabilityScore: s.reliabilityScore,
                    createdAt: s.createdAt,
                    _count: {
                        inventoryItems: invMap.get(id) ?? 0,
                        priceHistory: priceMap.get(id) ?? 0,
                    },
                };
            });
        }, 30_000);
    },

    async getById(id) {
        const supplier = await SupplierModel.findById(id).lean();
        if (!supplier) {
            throw ApiError.notFound('Supplier not found');
        }

        const [inventoryItems, priceHistoryCount, movementsCount] = await Promise.all([
            InventoryItemModel.find({ supplierId: id })
                .populate('productId', 'sku name unit')
                .lean(),
            PriceHistoryModel.countDocuments({ supplierId: id }),
            InventoryMovementModel.countDocuments({ supplierId: id }),
        ]);

        return {
            id: String(supplier._id),
            name: supplier.name,
            contactEmail: supplier.contactEmail,
            phone: supplier.phone,
            region: supplier.region,
            reliabilityScore: supplier.reliabilityScore,
            createdAt: supplier.createdAt,
            inventoryItems: inventoryItems.map((item) => {
                const prod = item.productId;
                return {
                    id: String(item._id),
                    productId: String(prod?._id ?? item.productId),
                    supplierId: String(item.supplierId),
                    availableQty: item.availableQty,
                    reservedQty: item.reservedQty,
                    unitCost: item.unitCost,
                    availabilityStatus: item.availabilityStatus,
                    lastRestockedAt: item.lastRestockedAt,
                    updatedAt: item.updatedAt,
                    product: prod
                        ? { id: String(prod._id), sku: prod.sku, name: prod.name, unit: prod.unit }
                        : null,
                };
            }),
            _count: {
                priceHistory: priceHistoryCount,
                inventoryMovements: movementsCount,
            },
        };
    },

    async create(data, actorId) {
        const supplier = await runInTransaction(async (session) => {
            const [created] = await SupplierModel.create([data], { session });
            const id = String(created._id);
            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'SUPPLIER_CREATED',
                    entityType: 'Supplier',
                    entityId: id,
                    metadataJson: { name: created.name, region: created.region },
                },
            ], { session });
            return created.toJSON();
        });
        cache.invalidatePrefix('suppliers:');
        cache.invalidatePrefix('dashboard:');
        return supplier;
    },

    async update(id, data, actorId) {
        const supplier = await runInTransaction(async (session) => {
            const updated = await SupplierModel.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true, session });
            if (!updated)
                throw ApiError.notFound('Supplier not found');

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'SUPPLIER_UPDATED',
                    entityType: 'Supplier',
                    entityId: id,
                    metadataJson: data,
                },
            ], { session });
            return updated.toJSON();
        });
        cache.invalidatePrefix('suppliers:');
        cache.invalidatePrefix('prices:');
        return supplier;
    },

    async remove(id, actorId) {
        const res = await runInTransaction(async (session) => {
            const existing = await SupplierModel.findById(id).session(session);
            if (!existing)
                throw ApiError.notFound('Supplier not found');

            await SupplierModel.deleteOne({ _id: id }, { session });
            await InventoryItemModel.deleteMany({ supplierId: id }, { session });
            await InventoryMovementModel.deleteMany({ supplierId: id }, { session });
            await PriceHistoryModel.updateMany({ supplierId: id }, { $set: { supplierId: null } }, { session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'SUPPLIER_DELETED',
                    entityType: 'Supplier',
                    entityId: id,
                    metadataJson: { name: existing.name },
                },
            ], { session });
            return { id };
        });
        cache.invalidatePrefix('suppliers:');
        cache.invalidatePrefix('dashboard:');
        cache.invalidatePrefix('prices:');
        cache.invalidatePrefix('inventory:');
        return res;
    },
};
