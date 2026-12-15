import { runInTransaction } from '../../config/db';
import { AuditLogModel } from '../../models/AuditLog';
import { InventoryItemModel } from '../../models/InventoryItem';
import { PriceHistoryModel } from '../../models/PriceHistory';
import { ProductModel } from '../../models/Product';
import { SupplierModel } from '../../models/Supplier';
import { PriceSourceType } from '../../types/enums';
import { ApiError } from '../../utils/ApiError';
import { cache } from '../../utils/cache';

export const pricesService = {
  async recordPrice(
    input: {
      productId: string;
      supplierId?: string | null;
      price: number;
      currency: string;
      sourceType: PriceSourceType;
      recordedAt?: Date;
    },
    actorId: string
  ) {
    const entry = await runInTransaction(async (session) => {
      const product = await ProductModel.findById(input.productId).session(session);
      if (!product) throw ApiError.notFound('Product not found');

      let supplierDoc = null;
      if (input.supplierId) {
        supplierDoc = await SupplierModel.findById(input.supplierId).session(session);
        if (!supplierDoc) throw ApiError.notFound('Supplier not found');
      }

      const [created] = await PriceHistoryModel.create(
        [
          {
            productId: input.productId,
            supplierId: input.supplierId ?? null,
            price: Number(input.price.toFixed(2)),
            currency: input.currency.toUpperCase(),
            sourceType: input.sourceType,
            recordedAt: input.recordedAt ?? new Date(),
          },
        ],
        { session }
      );

      await AuditLogModel.create(
        [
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
        ],
        { session }
      );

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
      };
    });

    cache.invalidatePrefix('prices:');
    cache.invalidatePrefix('dashboard:');
    return entry;
  },

  async bulkIngest(
    entries: Array<{
      productId: string;
      supplierId?: string | null;
      price: number;
      currency: string;
      sourceType: PriceSourceType;
      recordedAt?: Date;
    }>,
    actorId: string
  ) {
    const result = await runInTransaction(async (session) => {
      const productIds = Array.from(new Set(entries.map((e) => e.productId)));
      const supplierIds = Array.from(
        new Set(entries.map((e) => e.supplierId).filter((s): s is string => Boolean(s)))
      );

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

      const docs = await PriceHistoryModel.insertMany(
        entries.map((e) => ({
          productId: e.productId,
          supplierId: e.supplierId ?? null,
          price: Number(e.price.toFixed(2)),
          currency: e.currency.toUpperCase(),
          sourceType: e.sourceType,
          recordedAt: e.recordedAt ?? new Date(),
        })),
        { session }
      );

      await AuditLogModel.create(
        [
          {
            userId: actorId,
            action: 'MARKET_PRICES_BULK_INGESTED',
            entityType: 'PriceHistory',
            entityId: productIds.join(','),
            metadataJson: { insertedCount: docs.length, productCount: productIds.length },
          },
        ],
        { session }
      );

      return { insertedCount: docs.length };
    });

    cache.invalidatePrefix('prices:');
    cache.invalidatePrefix('dashboard:');
    return result;
  },

  async getHistory(productId: string, days: number, supplierId?: string) {
    const product = await ProductModel.findById(productId).lean();
    if (!product) throw ApiError.notFound('Product not found');

    const since = new Date();
    since.setDate(since.getDate() - days);

    const filter: Record<string, unknown> = {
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
    const periodChangePct =
      currentPrice !== null && firstPrice !== null && firstPrice > 0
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
        const sup = r.supplierId as unknown as {
          _id: unknown;
          name: string;
          region: string;
        } | null;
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

  async compareVendors(productId: string) {
    const product = await ProductModel.findById(productId).lean();
    if (!product) throw ApiError.notFound('Product not found');

    const [suppliers, inventoryItems, latestVendorPrices] = await Promise.all([
      SupplierModel.find().sort({ name: 1 }).lean(),
      InventoryItemModel.find({ productId }).lean(),
      PriceHistoryModel.find({ productId, supplierId: { $ne: null } })
        .sort({ recordedAt: -1 })
        .lean(),
    ]);

    const latestBySupplier = new Map<string, (typeof latestVendorPrices)[number]>();
    for (const row of latestVendorPrices) {
      if (row.supplierId) {
        const sid = String(row.supplierId);
        if (!latestBySupplier.has(sid)) {
          latestBySupplier.set(sid, row);
        }
      }
    }

    const inventoryBySupplier = new Map(
      inventoryItems.map((item) => [String(item.supplierId), item])
    );

    const vendors = suppliers
      .map((supplier) => {
        const sid = String(supplier._id);
        const priceRecord = latestBySupplier.get(sid);
        const invRecord = inventoryBySupplier.get(sid);
        if (!priceRecord && !invRecord) return null;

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
      .filter((v): v is NonNullable<typeof v> => v !== null)
      .sort(
        (a, b) =>
          (a.quotedPrice ?? Number.MAX_SAFE_INTEGER) -
          (b.quotedPrice ?? Number.MAX_SAFE_INTEGER)
      );

    const quotedPrices = vendors
      .map((v) => v.quotedPrice)
      .filter((p): p is number => p !== null);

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
        spreadAmount:
          lowestPrice !== null && highestPrice !== null
            ? Number((highestPrice - lowestPrice).toFixed(2))
            : 0,
        bestVendorId: vendors[0]?.supplierId ?? null,
      },
      vendors,
    };
  },
};
