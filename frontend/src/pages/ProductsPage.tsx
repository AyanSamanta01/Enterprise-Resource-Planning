import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRightLeft, Download, History, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { RecommendationBadge } from '../components/RecommendationBadge';
import { StatusBadge } from '../components/StatusBadge';
import { useAuthRoles } from '../store/authStore';
import { useErpStore } from '../store/erpStore';
import { MovementType, Product } from '../types/erp';

const createProductSchema = z.object({
  sku: z.string().trim().min(2, 'SKU must be at least 2 characters').max(50),
  name: z.string().trim().min(2, 'Product name is required').max(150),
  category: z.string().trim().min(2, 'Category is required').max(80),
  unit: z.string().trim().min(1, 'Unit is required').max(30),
  reorderLevel: z.number().min(0, 'Must be 0 or greater'),
  targetSafetyStock: z.number().min(0, 'Must be 0 or greater'),
});

type CreateProductValues = z.infer<typeof createProductSchema>;

const movementSchema = z.object({
  supplierId: z.string().uuid('Select a supplier'),
  movementType: z.enum(['RESTOCK', 'SALE_OR_ISSUE', 'ADJUSTMENT', 'RETURN']),
  quantity: z.number().refine((v) => !Number.isNaN(v) && v !== 0, 'Quantity cannot be zero'),
  unitCost: z
    .string()
    .optional()
    .refine((v) => !v || Number(v) > 0, 'Unit cost must be positive'),
  reason: z.string().trim().min(2, 'Reason is required').max(250),
});

type MovementValues = z.infer<typeof movementSchema>;

export function ProductsPage() {
  const { canEdit, isAdmin } = useAuthRoles();
  const suppliers = useErpStore((s) => s.suppliers);
  const fetchSuppliers = useErpStore((s) => s.fetchSuppliers);
  const invalidateDashboard = useErpStore((s) => s.invalidateDashboard);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [movementProduct, setMovementProduct] = useState<Product | null>(null);
  const [ledgerProduct, setLedgerProduct] = useState<Product | null>(null);
  const [ledgerItems, setLedgerItems] = useState<
    Array<{
      id: string;
      movementType: MovementType;
      changeQty: number;
      reason: string;
      createdAt: string;
      supplier: { name: string };
      user: { name: string };
    }>
  >([]);

  const productForm = useForm<CreateProductValues>({
    resolver: zodResolver(createProductSchema),
    defaultValues: {
      sku: '',
      name: '',
      category: 'Metals',
      unit: 'kg',
      reorderLevel: 100,
      targetSafetyStock: 250,
    },
  });

  const movementForm = useForm<MovementValues>({
    resolver: zodResolver(movementSchema),
    defaultValues: {
      supplierId: '',
      movementType: 'RESTOCK',
      quantity: 50,
      unitCost: '',
      reason: 'Purchase order delivery',
    },
  });

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await erpApi.listProducts({
        page,
        limit: 10,
        search: search || undefined,
        category: category !== 'ALL' ? category : undefined,
        status: status || undefined,
        sortBy: 'name',
        order: 'asc',
      });
      setProducts(res.items);
      setCategories(res.categories);
      setTotalPages(res.meta.totalPages);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, category, status]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    fetchSuppliers().then((s) => {
      if (s.length > 0 && !movementForm.getValues('supplierId')) {
        movementForm.setValue('supplierId', s[0].id);
      }
    });
  }, [fetchSuppliers, movementForm]);

  async function onCreateProduct(values: CreateProductValues) {
    try {
      await erpApi.createProduct({
        ...values,
        sku: values.sku.toUpperCase(),
      });
      setShowCreateModal(false);
      productForm.reset();
      invalidateDashboard();
      await loadProducts();
    } catch (err) {
      alert(extractErrorMessage(err));
    }
  }

  function openMovementModal(product: Product) {
    setMovementProduct(product);
    movementForm.reset({
      supplierId: suppliers[0]?.id ?? '',
      movementType: 'RESTOCK',
      quantity: 50,
      unitCost: '',
      reason: 'Purchase order delivery',
    });
  }

  async function onMovementSubmit(values: MovementValues) {
    if (!movementProduct) return;
    try {
      await erpApi.recordMovement({
        productId: movementProduct.id,
        supplierId: values.supplierId,
        movementType: values.movementType,
        quantity: values.quantity,
        unitCost: values.unitCost ? Number(values.unitCost) : undefined,
        reason: values.reason,
      });
      setMovementProduct(null);
      invalidateDashboard();
      await loadProducts();
    } catch (err) {
      alert(extractErrorMessage(err));
    }
  }

  async function openLedger(product: Product) {
    setLedgerProduct(product);
    try {
      const res = await erpApi.getProductMovements(product.id);
      setLedgerItems(res.items);
    } catch (err) {
      alert(extractErrorMessage(err));
    }
  }

  async function handleDelete(product: Product) {
    if (!window.confirm(`Delete ${product.name} (${product.sku})?`)) return;
    try {
      await erpApi.deleteProduct(product.id);
      invalidateDashboard();
      await loadProducts();
    } catch (err) {
      alert(extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Products &amp; Inventory</h1>
          <p className="text-sm opacity-70">
            Track real-time availability, reorder thresholds, and transactional stock movements
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => erpApi.downloadCsv('inventory')} className="btn btn-outline btn-sm gap-1.5">
            <Download className="h-3.5 w-3.5" />
            Export Inventory CSV
          </button>
          {canEdit && (
            <button onClick={() => setShowCreateModal(true)} className="btn btn-primary btn-sm gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              Add Product
            </button>
          )}
        </div>
      </div>

      <div className="card border border-base-content/10 bg-base-200 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="input input-bordered input-sm flex w-full items-center gap-2">
            <Search className="h-4 w-4 opacity-50" />
            <input
              type="text"
              placeholder="Search SKU or product name..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="grow"
            />
          </label>
          <select
            value={category}
            onChange={(e) => {
              setPage(1);
              setCategory(e.target.value);
            }}
            className="select select-bordered select-sm w-full"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
            className="select select-bordered select-sm w-full"
          >
            <option value="">All Availability Statuses</option>
            <option value="IN_STOCK">In Stock</option>
            <option value="LOW_STOCK">Low Stock</option>
            <option value="OUT_OF_STOCK">Out of Stock</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert alert-error alert-soft text-xs">
          <span>{error}</span>
        </div>
      )}

      <div className="card border border-base-content/10 bg-base-200 shadow">
        <div className="overflow-x-auto">
          <table className="table table-zebra table-sm">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Available / Reorder</th>
                <th>Availability</th>
                <th>Latest Price</th>
                <th>ML Signal</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center opacity-70">
                    <span className="loading loading-spinner loading-sm mr-2" />
                    Loading products...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center opacity-70">
                    No products match the selected filters.
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id} className="hover">
                    <td>
                      <p className="font-semibold">{p.name}</p>
                      <p className="font-mono text-[11px] opacity-65">{p.sku}</p>
                    </td>
                    <td>{p.category}</td>
                    <td>
                      <span className="font-semibold">
                        {p.totalAvailableQty} {p.unit}
                      </span>
                      <span className="block text-[11px] opacity-65">
                        Reorder ≤ {p.reorderLevel} {p.unit}
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={p.availabilityStatus} />
                    </td>
                    <td>
                      {p.latestPrice !== null ? (
                        <div>
                          <span className="font-semibold">
                            ₹{p.latestPrice.toLocaleString('en-IN')}
                          </span>
                          <span
                            className={`ml-1.5 text-[11px] ${
                              p.priceChangePct >= 0 ? 'text-success' : 'text-error'
                            }`}
                          >
                            ({p.priceChangePct >= 0 ? '+' : ''}
                            {p.priceChangePct}%)
                          </span>
                        </div>
                      ) : (
                        <span className="opacity-50">—</span>
                      )}
                    </td>
                    <td>
                      <RecommendationBadge recommendation={p.latestRecommendation} />
                    </td>
                    <td className="text-right">
                      <div className="join">
                        {canEdit && (
                          <button
                            onClick={() => openMovementModal(p)}
                            title="Adjust Stock"
                            className="btn btn-outline btn-xs join-item"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => openLedger(p)}
                          title="Movement Ledger"
                          className="btn btn-outline btn-xs join-item"
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => handleDelete(p)}
                            title="Delete Product"
                            className="btn btn-outline btn-error btn-xs join-item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs opacity-75">
        <span>
          Page {page} of {totalPages}
        </span>
        <div className="join">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="btn btn-outline btn-xs join-item"
          >
            Previous
          </button>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="btn btn-outline btn-xs join-item"
          >
            Next
          </button>
        </div>
      </div>

      {showCreateModal && (
        <dialog className="modal modal-open">
          <div className="modal-box border border-base-content/15 bg-base-200">
            <h3 className="text-lg font-bold">Add New Product</h3>
            <form onSubmit={productForm.handleSubmit(onCreateProduct)} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">SKU</legend>
                  <input
                    placeholder="STL-PLT-10"
                    className="input input-bordered input-sm w-full"
                    {...productForm.register('sku')}
                  />
                  {productForm.formState.errors.sku && (
                    <p className="text-xs text-error">
                      {productForm.formState.errors.sku.message}
                    </p>
                  )}
                </fieldset>
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Unit</legend>
                  <input
                    placeholder="kg / ton / bag"
                    className="input input-bordered input-sm w-full"
                    {...productForm.register('unit')}
                  />
                  {productForm.formState.errors.unit && (
                    <p className="text-xs text-error">
                      {productForm.formState.errors.unit.message}
                    </p>
                  )}
                </fieldset>
              </div>

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Product Name</legend>
                <input
                  className="input input-bordered input-sm w-full"
                  {...productForm.register('name')}
                />
                {productForm.formState.errors.name && (
                  <p className="text-xs text-error">
                    {productForm.formState.errors.name.message}
                  </p>
                )}
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Category</legend>
                <input
                  className="input input-bordered input-sm w-full"
                  {...productForm.register('category')}
                />
                {productForm.formState.errors.category && (
                  <p className="text-xs text-error">
                    {productForm.formState.errors.category.message}
                  </p>
                )}
              </fieldset>

              <div className="grid grid-cols-2 gap-3">
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Reorder Level</legend>
                  <input
                    type="number"
                    className="input input-bordered input-sm w-full"
                    {...productForm.register('reorderLevel', { valueAsNumber: true })}
                  />
                </fieldset>
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Safety Stock</legend>
                  <input
                    type="number"
                    className="input input-bordered input-sm w-full"
                    {...productForm.register('targetSafetyStock', { valueAsNumber: true })}
                  />
                </fieldset>
              </div>

              <div className="modal-action">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn btn-ghost btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={productForm.formState.isSubmitting}
                  className="btn btn-primary btn-sm"
                >
                  Create Product
                </button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setShowCreateModal(false)} />
        </dialog>
      )}

      {movementProduct && (
        <dialog className="modal modal-open">
          <div className="modal-box border border-base-content/15 bg-base-200">
            <h3 className="text-lg font-bold">Record Stock Movement</h3>
            <p className="text-xs opacity-70">
              {movementProduct.name} ({movementProduct.sku})
            </p>
            <form onSubmit={movementForm.handleSubmit(onMovementSubmit)} className="mt-4 space-y-3">
              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Supplier</legend>
                <select
                  className="select select-bordered select-sm w-full"
                  {...movementForm.register('supplierId')}
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.region})
                    </option>
                  ))}
                </select>
                {movementForm.formState.errors.supplierId && (
                  <p className="text-xs text-error">
                    {movementForm.formState.errors.supplierId.message}
                  </p>
                )}
              </fieldset>

              <div className="grid grid-cols-2 gap-3">
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Movement Type</legend>
                  <select
                    className="select select-bordered select-sm w-full"
                    {...movementForm.register('movementType')}
                  >
                    <option value="RESTOCK">RESTOCK (+)</option>
                    <option value="SALE_OR_ISSUE">SALE_OR_ISSUE (-)</option>
                    <option value="RETURN">RETURN (+)</option>
                    <option value="ADJUSTMENT">ADJUSTMENT (+/-)</option>
                  </select>
                </fieldset>
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">
                    Quantity ({movementProduct.unit})
                  </legend>
                  <input
                    type="number"
                    step="any"
                    className="input input-bordered input-sm w-full"
                    {...movementForm.register('quantity', { valueAsNumber: true })}
                  />
                  {movementForm.formState.errors.quantity && (
                    <p className="text-xs text-error">
                      {movementForm.formState.errors.quantity.message}
                    </p>
                  )}
                </fieldset>
              </div>

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">
                  Unit Cost INR (optional for existing stock)
                </legend>
                <input
                  type="number"
                  step="any"
                  placeholder="Leave blank to keep existing unit cost"
                  className="input input-bordered input-sm w-full"
                  {...movementForm.register('unitCost')}
                />
                {movementForm.formState.errors.unitCost && (
                  <p className="text-xs text-error">
                    {movementForm.formState.errors.unitCost.message}
                  </p>
                )}
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Reason / Reference</legend>
                <input
                  className="input input-bordered input-sm w-full"
                  {...movementForm.register('reason')}
                />
                {movementForm.formState.errors.reason && (
                  <p className="text-xs text-error">
                    {movementForm.formState.errors.reason.message}
                  </p>
                )}
              </fieldset>

              <div className="modal-action">
                <button
                  type="button"
                  onClick={() => setMovementProduct(null)}
                  className="btn btn-ghost btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={movementForm.formState.isSubmitting}
                  className="btn btn-primary btn-sm"
                >
                  Commit Transaction
                </button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setMovementProduct(null)} />
        </dialog>
      )}

      {ledgerProduct && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-2xl border border-base-content/15 bg-base-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">Stock Movement Ledger</h3>
                <p className="text-xs opacity-70">
                  {ledgerProduct.name} ({ledgerProduct.sku})
                </p>
              </div>
              <button onClick={() => setLedgerProduct(null)} className="btn btn-sm btn-ghost">
                Close
              </button>
            </div>
            <div className="mt-4 max-h-80 overflow-y-auto">
              <table className="table table-zebra table-xs">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Delta</th>
                    <th>Supplier</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerItems.map((m) => (
                    <tr key={m.id}>
                      <td className="opacity-70">{new Date(m.createdAt).toLocaleDateString()}</td>
                      <td className="font-mono text-[11px]">{m.movementType}</td>
                      <td className={`font-semibold ${m.changeQty >= 0 ? 'text-success' : 'text-error'}`}>
                        {m.changeQty >= 0 ? `+${m.changeQty}` : m.changeQty} {ledgerProduct.unit}
                      </td>
                      <td>{m.supplier.name}</td>
                      <td>{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setLedgerProduct(null)} />
        </dialog>
      )}
    </div>
  );
}
