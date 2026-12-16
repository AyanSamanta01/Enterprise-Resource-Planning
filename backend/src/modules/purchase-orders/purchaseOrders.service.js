import { randomBytes } from 'crypto';
import { runInTransaction } from '../../config/db.js';
import { AuditLogModel } from '../../models/AuditLog.js';
import { InventoryItemModel } from '../../models/InventoryItem.js';
import { InventoryMovementModel } from '../../models/InventoryMovement.js';
import { ProductModel } from '../../models/Product.js';
import { PurchaseOrderModel } from '../../models/PurchaseOrder.js';
import { SupplierModel } from '../../models/Supplier.js';
import { MovementType, PurchaseOrderStatus } from '../../constants/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { computeAvailabilityStatus } from '../../utils/availability.js';
import { cache } from '../../utils/cache.js';

function formatPo(doc) {
    const prod = doc.productId && typeof doc.productId === 'object' ? doc.productId : null;
    const sup = doc.supplierId && typeof doc.supplierId === 'object' ? doc.supplierId : null;
    const creator = doc.createdBy && typeof doc.createdBy === 'object' ? doc.createdBy : null;
    const approver = doc.approvedBy && typeof doc.approvedBy === 'object' ? doc.approvedBy : null;
    const receiver = doc.receivedBy && typeof doc.receivedBy === 'object' ? doc.receivedBy : null;
    return {
        id: String(doc._id),
        poNumber: doc.poNumber,
        productId: String(prod?._id ?? doc.productId),
        supplierId: String(sup?._id ?? doc.supplierId),
        product: prod ? { id: String(prod._id), sku: prod.sku, name: prod.name, unit: prod.unit } : null,
        supplier: sup ? { id: String(sup._id), name: sup.name, region: sup.region } : null,
        quantity: doc.quantity,
        unitPrice: doc.unitPrice,
        totalAmount: doc.totalAmount,
        status: doc.status,
        sourceSignal: doc.sourceSignal,
        expectedDeliveryDate: doc.expectedDeliveryDate,
        notes: doc.notes,
        createdBy: creator ? { id: String(creator._id), name: creator.name } : null,
        approvedBy: approver ? { id: String(approver._id), name: approver.name } : null,
        receivedBy: receiver ? { id: String(receiver._id), name: receiver.name } : null,
        approvedAt: doc.approvedAt,
        receivedAt: doc.receivedAt,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
}

function generatePoNumber() {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = randomBytes(2).toString('hex').toUpperCase();
    return `PO-${datePart}-${suffix}`;
}

async function fetchPopulatedPo(id, session = undefined) {
    const q = PurchaseOrderModel.findById(id)
        .populate('productId', 'sku name unit')
        .populate('supplierId', 'name region')
        .populate('createdBy', 'name')
        .populate('approvedBy', 'name')
        .populate('receivedBy', 'name');
    if (session)
        q.session(session);
    return q.lean();
}

export const purchaseOrdersService = {
    async list(query) {
        const filter = {};
        if (query.status)
            filter.status = query.status;
        if (query.productId)
            filter.productId = query.productId;

        const items = await PurchaseOrderModel.find(filter)
            .sort({ createdAt: -1 })
            .populate('productId', 'sku name unit')
            .populate('supplierId', 'name region')
            .populate('createdBy', 'name')
            .populate('approvedBy', 'name')
            .populate('receivedBy', 'name')
            .lean();

        return items.map(formatPo);
    },

    async create(input, actorId) {
        let expectedDeliveryDate = null;
        if (input.expectedDeliveryDate) {
            const parsed = new Date(input.expectedDeliveryDate);
            if (Number.isNaN(parsed.getTime())) {
                throw ApiError.badRequest('Invalid expectedDeliveryDate.');
            }
            expectedDeliveryDate = parsed;
        }

        const createdId = await runInTransaction(async (session) => {
            const product = await ProductModel.findById(input.productId).session(session);
            if (!product)
                throw ApiError.notFound('Product not found');
            const supplier = await SupplierModel.findById(input.supplierId).session(session);
            if (!supplier)
                throw ApiError.notFound('Supplier not found');

            const poNumber = generatePoNumber();
            const totalAmount = Number((input.quantity * input.unitPrice).toFixed(2));
            const [po] = await PurchaseOrderModel.create([
                {
                    poNumber,
                    productId: input.productId,
                    supplierId: input.supplierId,
                    quantity: input.quantity,
                    unitPrice: input.unitPrice,
                    totalAmount,
                    status: PurchaseOrderStatus.DRAFT,
                    sourceSignal: input.sourceSignal ?? 'MANUAL',
                    expectedDeliveryDate,
                    notes: input.notes ?? '',
                    createdBy: actorId,
                },
            ], { session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'PO_CREATED',
                    entityType: 'PurchaseOrder',
                    entityId: String(po._id),
                    metadataJson: {
                        poNumber,
                        product: product.name,
                        supplier: supplier.name,
                        quantity: input.quantity,
                        unitPrice: input.unitPrice,
                        totalAmount,
                        sourceSignal: po.sourceSignal,
                    },
                },
            ], { session });

            return String(po._id);
        });

        const doc = await fetchPopulatedPo(createdId);
        return formatPo(doc);
    },

    async approve(id, actorId) {
        await runInTransaction(async (session) => {
            const po = await PurchaseOrderModel.findById(id).session(session);
            if (!po)
                throw ApiError.notFound('Purchase Order not found');
            if (po.status !== PurchaseOrderStatus.DRAFT) {
                throw ApiError.badRequest(`Only DRAFT purchase orders can be approved (current: ${po.status}).`);
            }
            po.status = PurchaseOrderStatus.APPROVED;
            po.approvedBy = actorId;
            po.approvedAt = new Date();
            await po.save({ session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'PO_APPROVED',
                    entityType: 'PurchaseOrder',
                    entityId: id,
                    metadataJson: { poNumber: po.poNumber, quantity: po.quantity, totalAmount: po.totalAmount },
                },
            ], { session });
        });

        const doc = await fetchPopulatedPo(id);
        return formatPo(doc);
    },

    async receive(id, actorId) {
        await runInTransaction(async (session) => {
            const po = await PurchaseOrderModel.findById(id).session(session);
            if (!po)
                throw ApiError.notFound('Purchase Order not found');
            if (po.status !== PurchaseOrderStatus.APPROVED) {
                throw ApiError.badRequest(`Only APPROVED purchase orders can be received (current: ${po.status}).`);
            }

            const product = await ProductModel.findById(po.productId).session(session);
            if (!product)
                throw ApiError.notFound('Associated product not found');

            const existingInv = await InventoryItemModel.findOne({
                productId: po.productId,
                supplierId: po.supplierId,
            }).session(session);

            const now = new Date();
            if (existingInv) {
                const nextQty = existingInv.availableQty + po.quantity;
                existingInv.availableQty = nextQty;
                existingInv.unitCost = po.unitPrice;
                existingInv.availabilityStatus = computeAvailabilityStatus(nextQty, product.reorderLevel);
                existingInv.lastRestockedAt = now;
                await existingInv.save({ session });
            }
            else {
                await InventoryItemModel.create([
                    {
                        productId: po.productId,
                        supplierId: po.supplierId,
                        availableQty: po.quantity,
                        reservedQty: 0,
                        unitCost: po.unitPrice,
                        availabilityStatus: computeAvailabilityStatus(po.quantity, product.reorderLevel),
                        lastRestockedAt: now,
                    },
                ], { session });
            }

            await InventoryMovementModel.create([
                {
                    productId: po.productId,
                    supplierId: po.supplierId,
                    changeQty: po.quantity,
                    movementType: MovementType.RESTOCK,
                    reason: `Goods receipt from ${po.poNumber}`,
                    performedBy: actorId,
                },
            ], { session });

            po.status = PurchaseOrderStatus.RECEIVED;
            po.receivedBy = actorId;
            po.receivedAt = now;
            await po.save({ session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'PO_RECEIVED',
                    entityType: 'PurchaseOrder',
                    entityId: id,
                    metadataJson: {
                        poNumber: po.poNumber,
                        productId: String(po.productId),
                        addedQty: po.quantity,
                        unitCost: po.unitPrice,
                    },
                },
            ], { session });
        });

        cache.invalidatePrefix('dashboard:');
        cache.invalidatePrefix('inventory:');
        const doc = await fetchPopulatedPo(id);
        return formatPo(doc);
    },

    async cancel(id, actorId) {
        await runInTransaction(async (session) => {
            const po = await PurchaseOrderModel.findById(id).session(session);
            if (!po)
                throw ApiError.notFound('Purchase Order not found');
            if (po.status === PurchaseOrderStatus.RECEIVED || po.status === PurchaseOrderStatus.CANCELLED) {
                throw ApiError.badRequest(`Cannot cancel purchase order with status ${po.status}.`);
            }
            po.status = PurchaseOrderStatus.CANCELLED;
            await po.save({ session });

            await AuditLogModel.create([
                {
                    userId: actorId,
                    action: 'PO_CANCELLED',
                    entityType: 'PurchaseOrder',
                    entityId: id,
                    metadataJson: { poNumber: po.poNumber },
                },
            ], { session });
        });

        const doc = await fetchPopulatedPo(id);
        return formatPo(doc);
    },
};
