import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, ClipboardCheck, PackageCheck, Plus, ShoppingCart, X, XCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { RecommendationBadge } from '../components/RecommendationBadge';
import { WaveLoader } from '../components/WaveLoader';
import { useAuthRoles } from '../store/authStore';
import { useErpStore } from '../store/erpStore';
import { useToastStore } from '../store/toastStore';

const createPoSchema = z.object({
    productId: z.string().min(1, 'Select a product'),
    supplierId: z.string().min(1, 'Select a supplier'),
    quantity: z.coerce.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1'),
    unitPrice: z.coerce
        .number({ invalid_type_error: 'Enter a valid unit price' })
        .finite('Enter a valid unit price')
        .positive('Unit price must be greater than 0'),
    sourceSignal: z.enum(['BUY_NOW', 'WAIT', 'HOLD', 'MANUAL']).default('MANUAL'),
    expectedDeliveryDate: z.string().optional(),
    notes: z.string().max(400).optional(),
});

const STATUS_BADGE = {
    DRAFT: 'badge-warning badge-soft',
    APPROVED: 'badge-info badge-soft',
    RECEIVED: 'badge-success badge-soft',
    CANCELLED: 'badge-error badge-soft',
};

export function PurchaseOrdersPage() {
    const { canEdit } = useAuthRoles();
    const location = useLocation();
    const navigate = useNavigate();
    const showNotification = useToastStore((s) => s.showNotification);
    const products = useErpStore((s) => s.catalogProducts);
    const suppliers = useErpStore((s) => s.suppliers);
    const fetchCatalogProducts = useErpStore((s) => s.fetchCatalogProducts);
    const fetchSuppliers = useErpStore((s) => s.fetchSuppliers);
    const invalidateDashboard = useErpStore((s) => s.invalidateDashboard);

    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('');
    const [actingId, setActingId] = useState(null);
    const [showModal, setShowModal] = useState(false);
    const [modalError, setModalError] = useState(null);
    const [error, setError] = useState(null);
    const prefillAppliedRef = useRef(false);

    const poForm = useForm({
        resolver: zodResolver(createPoSchema),
        defaultValues: {
            productId: '',
            supplierId: '',
            quantity: 50,
            unitPrice: undefined,
            sourceSignal: 'MANUAL',
            expectedDeliveryDate: '',
            notes: '',
        },
    });

    const loadOrders = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const list = await erpApi.listPurchaseOrders(statusFilter ? { status: statusFilter } : undefined);
            setOrders(list);
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setLoading(false);
        }
    }, [statusFilter]);

    useEffect(() => {
        Promise.all([fetchCatalogProducts(), fetchSuppliers()]).catch(() => { });
        loadOrders();
    }, [fetchCatalogProducts, fetchSuppliers, loadOrders]);

    useEffect(() => {
        const prefill = location.state?.prefillPo;
        if (!prefill || !canEdit || prefillAppliedRef.current)
            return;
        prefillAppliedRef.current = true;
        setModalError(null);
        poForm.reset({
            productId: prefill.productId ?? products[0]?.id ?? '',
            supplierId: prefill.supplierId ?? suppliers[0]?.id ?? '',
            quantity: prefill.quantity ?? 50,
            unitPrice: prefill.unitPrice ?? '',
            sourceSignal: prefill.sourceSignal ?? 'MANUAL',
            expectedDeliveryDate: '',
            notes: prefill.notes ?? '',
        });
        setShowModal(true);
        navigate(location.pathname, { replace: true, state: null });
    }, [location.state, location.pathname, navigate, canEdit, poForm, products, suppliers]);

    useEffect(() => {
        if (!showModal)
            return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setShowModal(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [showModal]);

    const summary = useMemo(() => {
        let draft = 0;
        let approved = 0;
        let receivedValue = 0;
        for (const o of orders) {
            if (o.status === 'DRAFT')
                draft += 1;
            else if (o.status === 'APPROVED')
                approved += 1;
            else if (o.status === 'RECEIVED')
                receivedValue += o.totalAmount;
        }
        return { total: orders.length, draft, approved, receivedValue };
    }, [orders]);

    async function onCreatePo(values) {
        setModalError(null);
        setError(null);
        try {
            const created = await erpApi.createPurchaseOrder({
                ...values,
                expectedDeliveryDate: values.expectedDeliveryDate || undefined,
            });
            setShowModal(false);
            poForm.reset({
                productId: products[0]?.id ?? '',
                supplierId: suppliers[0]?.id ?? '',
                quantity: 50,
                unitPrice: '',
                sourceSignal: 'MANUAL',
                expectedDeliveryDate: '',
                notes: '',
            });
            showNotification({
                variant: 'success',
                title: 'Draft PO Created',
                message: `${created.poNumber} created for ${created.product?.name ?? 'product'} (₹${created.totalAmount.toLocaleString('en-IN')}).`,
                durationMs: 4000,
            });
            await loadOrders();
        }
        catch (err) {
            setModalError(extractErrorMessage(err));
        }
    }

    async function handleAction(po, actionType) {
        setActingId(po.id);
        setError(null);
        try {
            if (actionType === 'approve') {
                await erpApi.approvePurchaseOrder(po.id);
                showNotification({
                    variant: 'success',
                    title: 'PO Approved',
                    message: `${po.poNumber} is approved and ready for goods receipt.`,
                });
            }
            else if (actionType === 'receive') {
                await erpApi.receivePurchaseOrder(po.id);
                invalidateDashboard();
                showNotification({
                    variant: 'success',
                    title: 'Goods Received & Restocked',
                    message: `${po.poNumber} received (+${po.quantity} ${po.product?.unit ?? 'units'}). Product inventory updated atomically.`,
                    durationMs: 5000,
                });
            }
            else if (actionType === 'cancel') {
                await erpApi.cancelPurchaseOrder(po.id);
                showNotification({
                    variant: 'warning',
                    title: 'PO Cancelled',
                    message: `${po.poNumber} has been cancelled.`,
                });
            }
            await loadOrders();
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setActingId(null);
        }
    }

    function openNewModal() {
        setModalError(null);
        poForm.reset({
            productId: products[0]?.id ?? '',
            supplierId: suppliers[0]?.id ?? '',
            quantity: 50,
            unitPrice: '',
            sourceSignal: 'MANUAL',
            expectedDeliveryDate: '',
            notes: '',
        });
        setShowModal(true);
    }

    const watchedQty = Number(poForm.watch('quantity')) || 0;
    const watchedPrice = Number(poForm.watch('unitPrice')) || 0;
    const estimatedTotal = watchedQty > 0 && watchedPrice > 0 ? watchedQty * watchedPrice : 0;

    return (<div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Purchase Orders &amp; Goods Receipt</h1>
          <p className="text-sm opacity-70">
            Convert ML procurement signals and best vendor quotes into approved orders &amp; atomic stock restocks
          </p>
        </div>
        {canEdit && (<button type="button" onClick={openNewModal} className="btn btn-primary btn-sm gap-1.5">
            <Plus className="h-4 w-4"/>
            New Purchase Order
          </button>)}
      </div>

      <div className="stats stats-vertical sm:stats-horizontal w-full border border-base-content/10 bg-base-200 shadow">
        <div className="stat">
          <div className="stat-figure text-primary">
            <ShoppingCart className="h-5 w-5"/>
          </div>
          <div className="stat-title text-xs uppercase">Purchase Orders</div>
          <div className="stat-value text-xl">{summary.total}</div>
          <div className="stat-desc">Filtered view</div>
        </div>
        <div className="stat">
          <div className="stat-figure text-warning">
            <ClipboardCheck className="h-5 w-5"/>
          </div>
          <div className="stat-title text-xs uppercase">Pending Approval</div>
          <div className="stat-value text-xl text-warning">{summary.draft}</div>
          <div className="stat-desc">DRAFT status</div>
        </div>
        <div className="stat">
          <div className="stat-figure text-info">
            <PackageCheck className="h-5 w-5"/>
          </div>
          <div className="stat-title text-xs uppercase">Awaiting Receipt</div>
          <div className="stat-value text-xl text-info">{summary.approved}</div>
          <div className="stat-desc">APPROVED for GRN</div>
        </div>
        <div className="stat">
          <div className="stat-figure text-success">
            <CheckCircle2 className="h-5 w-5"/>
          </div>
          <div className="stat-title text-xs uppercase">Received Value</div>
          <div className="stat-value text-xl text-success">
            ₹{summary.receivedValue.toLocaleString('en-IN')}
          </div>
          <div className="stat-desc">Restocked into ledger</div>
        </div>
      </div>

      <div className="card border border-primary/25 bg-base-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
                { value: '', label: 'All' },
                { value: 'DRAFT', label: 'Draft' },
                { value: 'APPROVED', label: 'Approved' },
                { value: 'RECEIVED', label: 'Received' },
                { value: 'CANCELLED', label: 'Cancelled' },
            ].map((tab) => (<button key={tab.label} type="button" onClick={() => setStatusFilter(tab.value)} className={`btn btn-sm font-semibold ${statusFilter === tab.value ? 'btn-primary' : 'btn-outline border-primary/35'}`}>
                {tab.label}
              </button>))}
          </div>
        </div>
      </div>

      {error && (<div role="alert" className="alert alert-error alert-soft text-xs">
          <span>{error}</span>
        </div>)}

      <div className="card border border-base-content/10 bg-base-200 shadow">
        <div className="card-body p-5">
          {loading ? (<WaveLoader label="Loading purchase orders..."/>) : orders.length === 0 ? (<p className="py-6 text-center text-sm opacity-70">
              No purchase orders found for this filter.
            </p>) : (<div className="overflow-x-auto">
              <table className="table table-zebra table-sm">
                <thead>
                  <tr>
                    <th>PO Number</th>
                    <th>Product</th>
                    <th>Supplier</th>
                    <th>Qty &amp; Unit Price</th>
                    <th>Total Amount</th>
                    <th>ML Signal</th>
                    <th>Status</th>
                    {canEdit && <th className="text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {orders.map((po) => {
                    const busy = actingId === po.id;
                    return (<tr key={po.id}>
                        <td>
                          <p className="font-mono text-xs font-bold">{po.poNumber}</p>
                          <p className="text-[11px] opacity-60">
                            {new Date(po.createdAt).toLocaleDateString()}
                          </p>
                        </td>
                        <td>
                          <p className="font-semibold">{po.product?.name ?? 'Product'}</p>
                          <p className="font-mono text-[11px] opacity-60">{po.product?.sku}</p>
                        </td>
                        <td>
                          <p className="font-medium">{po.supplier?.name ?? 'Supplier'}</p>
                          <p className="text-[11px] opacity-60">{po.supplier?.region}</p>
                        </td>
                        <td>
                          <p className="font-semibold">
                            {po.quantity} {po.product?.unit ?? 'units'}
                          </p>
                          <p className="text-[11px] opacity-70">
                            @ ₹{po.unitPrice.toLocaleString('en-IN')}
                          </p>
                        </td>
                        <td className="font-bold">
                          ₹{po.totalAmount.toLocaleString('en-IN')}
                        </td>
                        <td>
                          {po.sourceSignal === 'MANUAL' ? (<span className="badge badge-ghost badge-xs">MANUAL</span>) : (<RecommendationBadge recommendation={po.sourceSignal}/>)}
                        </td>
                        <td>
                          <span className={`badge badge-xs font-semibold ${STATUS_BADGE[po.status] ?? 'badge-ghost'}`}>
                            {po.status}
                          </span>
                        </td>
                        {canEdit && (<td className="text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              {po.status === 'DRAFT' && (<button type="button" disabled={busy} onClick={() => handleAction(po, 'approve')} className="btn btn-info btn-xs gap-1 text-white">
                                  <CheckCircle2 className="h-3 w-3"/>
                                  Approve
                                </button>)}
                              {po.status === 'APPROVED' && (<button type="button" disabled={busy} onClick={() => handleAction(po, 'receive')} className="btn btn-success btn-xs gap-1 text-white">
                                  <PackageCheck className="h-3 w-3"/>
                                  Receive (Restock)
                                </button>)}
                              {(po.status === 'DRAFT' || po.status === 'APPROVED') && (<button type="button" disabled={busy} onClick={() => handleAction(po, 'cancel')} className="btn btn-ghost btn-xs gap-1 text-error">
                                  <XCircle className="h-3 w-3"/>
                                  Cancel
                                </button>)}
                            </div>
                          </td>)}
                      </tr>);
                  })}
                </tbody>
              </table>
            </div>)}
        </div>
      </div>

      {showModal && (<dialog className="modal modal-open z-[80]">
          <div className="modal-box w-full max-w-lg border border-base-content/15 p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">Create Draft Purchase Order</h3>
                <p className="text-xs opacity-70">Select product, supplier, quantity &amp; quoted unit price</p>
              </div>
              <button type="button" aria-label="Close modal" onClick={() => setShowModal(false)} className="btn btn-ghost btn-circle btn-xs">
                <X className="h-4 w-4"/>
              </button>
            </div>

            {modalError && (<div role="alert" className="alert alert-error alert-soft mt-3 py-2 text-xs">
                <span>{modalError}</span>
              </div>)}

            <form onSubmit={poForm.handleSubmit(onCreatePo)} className="mt-4 space-y-3">
              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Product</legend>
                <select className="select select-bordered select-sm w-full" {...poForm.register('productId')}>
                  <option value="">Select product...</option>
                  {products.map((p) => (<option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>))}
                </select>
                {poForm.formState.errors.productId && (<p className="text-xs text-error">{poForm.formState.errors.productId.message}</p>)}
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Supplier</legend>
                <select className="select select-bordered select-sm w-full" {...poForm.register('supplierId')}>
                  <option value="">Select supplier...</option>
                  {suppliers.map((s) => (<option key={s.id} value={s.id}>
                      {s.name} ({s.region})
                    </option>))}
                </select>
                {poForm.formState.errors.supplierId && (<p className="text-xs text-error">{poForm.formState.errors.supplierId.message}</p>)}
              </fieldset>

              <div className="grid grid-cols-2 gap-3">
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Quantity</legend>
                  <input type="number" min={1} className="input input-bordered input-sm w-full" {...poForm.register('quantity')}/>
                  {poForm.formState.errors.quantity && (<p className="text-xs text-error">{poForm.formState.errors.quantity.message}</p>)}
                </fieldset>
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Quoted Unit Price (INR)</legend>
                  <input type="number" step="any" placeholder="e.g. 850" className="input input-bordered input-sm w-full" {...poForm.register('unitPrice')}/>
                  {poForm.formState.errors.unitPrice && (<p className="text-xs text-error">{poForm.formState.errors.unitPrice.message}</p>)}
                </fieldset>
              </div>

              {estimatedTotal > 0 && (<div className="clay-surface flex items-center justify-between px-3 py-2 text-xs">
                  <span className="opacity-75">Estimated PO Total</span>
                  <span className="font-bold text-primary">₹{estimatedTotal.toLocaleString('en-IN')}</span>
                </div>)}

              <div className="grid grid-cols-2 gap-3">
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Source Signal</legend>
                  <select className="select select-bordered select-sm w-full" {...poForm.register('sourceSignal')}>
                    <option value="MANUAL">MANUAL</option>
                    <option value="BUY_NOW">BUY_NOW</option>
                    <option value="HOLD">HOLD</option>
                    <option value="WAIT">WAIT</option>
                  </select>
                </fieldset>
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Expected Delivery (Optional)</legend>
                  <input type="date" className="input input-bordered input-sm w-full" {...poForm.register('expectedDeliveryDate')}/>
                </fieldset>
              </div>

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Notes</legend>
                <input type="text" placeholder="Procurement rationale or PO memo" className="input input-bordered input-sm w-full" {...poForm.register('notes')}/>
              </fieldset>

              <div className="modal-action">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-ghost btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={poForm.formState.isSubmitting} className="btn btn-primary btn-sm">
                  {poForm.formState.isSubmitting ? 'Creating...' : 'Create Draft PO'}
                </button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowModal(false)}/>
        </dialog>)}
    </div>);
}
