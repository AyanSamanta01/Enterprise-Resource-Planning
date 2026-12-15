import { runInTransaction } from '../../config/db';
import { AuditLogModel } from '../../models/AuditLog';
import { InventoryItemModel } from '../../models/InventoryItem';
import { InventoryMovementModel } from '../../models/InventoryMovement';
import { ProductModel } from '../../models/Product';
import { SupplierModel } from '../../models/Supplier';
import { AvailabilityStatus, MovementType } from '../../types/enums';
import { ApiError } from '../../utils/ApiError';
import { computeAvailabilityStatus } from '../../utils/availability';
import { cache } from '../../utils/cache';
import { buildPaginationMeta } from '../../utils/pagination';

function serializeMovement(m: Record<string, unknown>) {
  const prod = m.productId as { _id: unknown; sku: string; name: string; unit: string } | undefined;
  const sup = m.supplierId as { _id: unknown; name: string } | undefined;
  const usr = m.performedBy as
    | { _id: unknown; name: string; email?: string; role: string }
    | undefined;

  return {
    id: String(m._id),
    productId: String(prod?._id ?? m.productId),
    supplierId: String(sup?._id ?? m.supplierId),
    changeQty: m.changeQty,
    movementType: m.movementType,
    reason: m.reason,
    performedBy: String(usr?._id ?? m.performedBy),
    createdAt: m.createdAt,
    ...(prod
      ? { product: { id: String(prod._id), sku: prod.sku, name: prod.name, unit: prod.unit } }
      : {}),
    ...(sup ? { supplier: { id: String(sup._id), name: sup.name } } : {}),
    ...(usr
      ? {
          user: {
            id: String(usr._id),
            name: usr.name,
            ...(usr.email ? { email: usr.email } : {}),
            role: usr.role,
          },
        }
      : {}),
  };
}

export const inventoryService = {
  async getOverview() {
    return cache.getOrSet(
      'inventory:overview',
      async () => {
        const [products, allItems, recentMovements] = await Promise.all([
          ProductModel.find().sort({ name: 1 }).lean(),
          InventoryItemModel.find().lean(),
          InventoryMovementModel.find()
            .sort({ createdAt: -1 })
            .limit(10)
            .populate('productId', 'sku name unit')
            .populate('supplierId', 'name')
            .populate('performedBy', 'name role')
            .lean(),
        ]);

        const itemsByProduct = new Map<string, typeof allItems>();
        for (const item of allItems) {
          const pid = String(item.productId);
          const list = itemsByProduct.get(pid) ?? [];
          list.push(item);
          itemsByProduct.set(pid, list);
        }

        const summary = {
          totalProducts: products.length,
          inStockCount: 0,
          lowStockCount: 0,
          outOfStockCount: 0,
          totalInventoryValue: 0,
        };

        const lowStockAlerts: Array<{
          productId: string;
          sku: string;
          name: string;
          category: string;
          unit: string;
          availableQty: number;
          reorderLevel: number;
          targetSafetyStock: number;
          deficitToSafety: number;
          availabilityStatus: AvailabilityStatus;
        }> = [];

        for (const product of products) {
          const pid = String(product._id);
          const items = itemsByProduct.get(pid) ?? [];
          const totalQty = items.reduce((sum, i) => sum + i.availableQty, 0);
          const totalVal = items.reduce((sum, i) => sum + i.availableQty * i.unitCost, 0);
          summary.totalInventoryValue += totalVal;

          const status = computeAvailabilityStatus(totalQty, product.reorderLevel);
          if (status === AvailabilityStatus.IN_STOCK) summary.inStockCount += 1;
          else if (status === AvailabilityStatus.LOW_STOCK) summary.lowStockCount += 1;
          else summary.outOfStockCount += 1;

          if (status !== AvailabilityStatus.IN_STOCK) {
            lowStockAlerts.push({
              productId: pid,
              sku: product.sku,
              name: product.name,
              category: product.category,
              unit: product.unit,
              availableQty: Number(totalQty.toFixed(2)),
              reorderLevel: product.reorderLevel,
              targetSafetyStock: product.targetSafetyStock,
              deficitToSafety: Number(Math.max(0, product.targetSafetyStock - totalQty).toFixed(2)),
              availabilityStatus: status,
            });
          }
        }

        summary.totalInventoryValue = Number(summary.totalInventoryValue.toFixed(2));

        return {
          summary,
          lowStockAlerts,
          recentMovements: recentMovements.map((m) =>
            serializeMovement(m as unknown as Record<string, unknown>)
          ),
        };
      },
      20_000
    );
  },

  async recordMovement(
    input: {
      productId: string;
      supplierId: string;
      movementType: MovementType;
      quantity: number;
      unitCost?: number;
      reason: string;
    },
    actorId: string
  ) {
    const created = await runInTransaction(async (session) => {
      const product = await ProductModel.findById(input.productId).session(session);
      if (!product) throw ApiError.notFound('Product not found');

      const supplier = await SupplierModel.findById(input.supplierId).session(session);
      if (!supplier) throw ApiError.notFound('Supplier not found');

      let changeQty = input.quantity;
      if (
        input.movementType === MovementType.RESTOCK ||
        input.movementType === MovementType.RETURN
      ) {
        if (input.quantity <= 0) {
          throw ApiError.badRequest(`${input.movementType} quantity must be positive`);
        }
        changeQty = Math.abs(input.quantity);
      } else if (input.movementType === MovementType.SALE_OR_ISSUE) {
        if (input.quantity <= 0) {
          throw ApiError.badRequest('SALE_OR_ISSUE quantity must be a positive amount to deduct');
        }
        changeQty = -Math.abs(input.quantity);
      }

      const existingItem = await InventoryItemModel.findOne({
        productId: input.productId,
        supplierId: input.supplierId,
      }).session(session);

      const currentQty = existingItem?.availableQty ?? 0;
      const nextQty = Number((currentQty + changeQty).toFixed(4));

      if (nextQty < 0) {
        throw ApiError.badRequest(
          `Insufficient stock for ${product.name} (${supplier.name}). Available: ${currentQty}, attempted change: ${changeQty}`
        );
      }

      const nextStatus = computeAvailabilityStatus(nextQty, product.reorderLevel);
      const effectiveCost = input.unitCost ?? existingItem?.unitCost ?? 0;
      if (!existingItem && effectiveCost <= 0) {
        throw ApiError.badRequest(
          'unitCost is required when initializing inventory for a new product-supplier pair'
        );
      }

      const inventoryItemDoc = await InventoryItemModel.findOneAndUpdate(
        { productId: input.productId, supplierId: input.supplierId },
        {
          $set: {
            availableQty: nextQty,
            unitCost: input.unitCost ?? existingItem?.unitCost ?? effectiveCost,
            availabilityStatus: nextStatus,
            ...(input.movementType === MovementType.RESTOCK
              ? { lastRestockedAt: new Date() }
              : {}),
          },
          $setOnInsert: {
            reservedQty: 0,
            ...(input.movementType !== MovementType.RESTOCK ? { lastRestockedAt: null } : {}),
          },
        },
        { new: true, upsert: true, session }
      );

      const [movementDoc] = await InventoryMovementModel.create(
        [
          {
            productId: input.productId,
            supplierId: input.supplierId,
            changeQty,
            movementType: input.movementType,
            reason: input.reason,
            performedBy: actorId,
          },
        ],
        { session }
      );

      await AuditLogModel.create(
        [
          {
            userId: actorId,
            action: 'INVENTORY_MOVEMENT_RECORDED',
            entityType: 'InventoryItem',
            entityId: String(inventoryItemDoc._id),
            metadataJson: {
              productId: input.productId,
              supplierId: input.supplierId,
              movementType: input.movementType,
              previousQty: currentQty,
              changeQty,
              newQty: nextQty,
              availabilityStatus: nextStatus,
              reason: input.reason,
            },
          },
        ],
        { session }
      );

      return {
        inventoryItem: {
          ...inventoryItemDoc.toJSON(),
          product: {
            id: String(product._id),
            sku: product.sku,
            name: product.name,
            unit: product.unit,
            reorderLevel: product.reorderLevel,
          },
          supplier: {
            id: String(supplier._id),
            name: supplier.name,
          },
        },
        movement: {
          id: String(movementDoc._id),
          productId: input.productId,
          supplierId: input.supplierId,
          changeQty: movementDoc.changeQty,
          movementType: movementDoc.movementType,
          reason: movementDoc.reason,
          performedBy: actorId,
          createdAt: movementDoc.createdAt,
        },
      };
    });

    cache.invalidatePrefix('inventory:');
    cache.invalidatePrefix('products:');
    cache.invalidatePrefix('dashboard:');
    cache.invalidatePrefix('prices:');
    return created;
  },

  async updateReservation(
    input: {
      productId: string;
      supplierId: string;
      action: 'RESERVE' | 'RELEASE';
      quantity: number;
      reason: string;
    },
    actorId: string
  ) {
    const result = await runInTransaction(async (session) => {
      const item = await InventoryItemModel.findOne({
        productId: input.productId,
        supplierId: input.supplierId,
      }).session(session);
      if (!item) {
        throw ApiError.notFound('Inventory item not found for this product and supplier');
      }

      const product = await ProductModel.findById(input.productId)
        .select('sku name unit')
        .session(session);
      const supplier = await SupplierModel.findById(input.supplierId)
        .select('name')
        .session(session);

      if (!product || !supplier) {
        throw ApiError.notFound('Inventory item not found for this product and supplier');
      }

      let nextReserved = item.reservedQty;
      if (input.action === 'RESERVE') {
        if (item.reservedQty + input.quantity > item.availableQty) {
          throw ApiError.badRequest(
            `Cannot reserve ${input.quantity} ${product.unit}. Unreserved stock: ${item.availableQty - item.reservedQty}`
          );
        }
        nextReserved = Number((item.reservedQty + input.quantity).toFixed(4));
      } else {
        if (input.quantity > item.reservedQty) {
          throw ApiError.badRequest(
            `Cannot release ${input.quantity} ${product.unit}. Currently reserved: ${item.reservedQty}`
          );
        }
        nextReserved = Number((item.reservedQty - input.quantity).toFixed(4));
      }

      const updated = await InventoryItemModel.findByIdAndUpdate(
        item._id,
        { $set: { reservedQty: nextReserved } },
        { new: true, session }
      );

      await AuditLogModel.create(
        [
          {
            userId: actorId,
            action: input.action === 'RESERVE' ? 'STOCK_RESERVED' : 'STOCK_RELEASED',
            entityType: 'InventoryItem',
            entityId: String(item._id),
            metadataJson: {
              productId: input.productId,
              supplierId: input.supplierId,
              previousReserved: item.reservedQty,
              newReserved: nextReserved,
              quantity: input.quantity,
              reason: input.reason,
            },
          },
        ],
        { session }
      );

      return {
        ...updated!.toJSON(),
        product: {
          id: String(product._id),
          sku: product.sku,
          name: product.name,
          unit: product.unit,
        },
        supplier: {
          id: String(supplier._id),
          name: supplier.name,
        },
      };
    });

    cache.invalidatePrefix('inventory:');
    cache.invalidatePrefix('products:');
    cache.invalidatePrefix('dashboard:');
    return result;
  },

  async listMovements(query: {
    page: number;
    limit: number;
    productId?: string;
    supplierId?: string;
    movementType?: MovementType;
  }) {
    const filter: Record<string, unknown> = {};
    if (query.productId) filter.productId = query.productId;
    if (query.supplierId) filter.supplierId = query.supplierId;
    if (query.movementType) filter.movementType = query.movementType;

    const [total, items] = await Promise.all([
      InventoryMovementModel.countDocuments(filter),
      InventoryMovementModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .populate('productId', 'sku name unit')
        .populate('supplierId', 'name')
        .populate('performedBy', 'name role')
        .lean(),
    ]);

    return {
      items: items.map((m) => serializeMovement(m as unknown as Record<string, unknown>)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  },

  async getProductMovements(productId: string, page: number, limit: number) {
    const product = await ProductModel.findById(productId).lean();
    if (!product) {
      throw ApiError.notFound('Product not found');
    }

    const [total, items] = await Promise.all([
      InventoryMovementModel.countDocuments({ productId }),
      InventoryMovementModel.find({ productId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('supplierId', 'name')
        .populate('performedBy', 'name email role')
        .lean(),
    ]);

    return {
      product: {
        id: String(product._id),
        sku: product.sku,
        name: product.name,
        unit: product.unit,
      },
      items: items.map((m) => serializeMovement(m as unknown as Record<string, unknown>)),
      meta: buildPaginationMeta(page, limit, total),
    };
  },
};
