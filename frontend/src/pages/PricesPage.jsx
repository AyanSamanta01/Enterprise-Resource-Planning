import { zodResolver } from '@hookform/resolvers/zod';
import { Award, Plus, ShoppingCart } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, } from 'recharts';
import { z } from 'zod';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { StatusBadge } from '../components/StatusBadge';
import { WaveLoader } from '../components/WaveLoader';
import { useAuthRoles } from '../store/authStore';
import { useErpStore } from '../store/erpStore';
import { useUiStore } from '../store/uiStore';

const logPriceSchema = z.object({
    price: z.number().positive('Price must be greater than 0'),
    supplierId: z.string().optional(),
    sourceType: z.enum(['MANUAL_ENTRY', 'SUPPLIER_FEED', 'MARKET_SURVEY']),
});

export function PricesPage() {
    const { canEdit } = useAuthRoles();
    const navigate = useNavigate();
    const products = useErpStore((s) => s.catalogProducts);
    const suppliers = useErpStore((s) => s.suppliers);
    const fetchCatalogProducts = useErpStore((s) => s.fetchCatalogProducts);
    const fetchSuppliers = useErpStore((s) => s.fetchSuppliers);
    const invalidateDashboard = useErpStore((s) => s.invalidateDashboard);

    const selectedProductId = useUiStore((s) => s.selectedProductId);
    const setSelectedProductId = useUiStore((s) => s.setSelectedProductId);

    const [days, setDays] = useState(90);

    const [history, setHistory] = useState([]);
    const [analytics, setAnalytics] = useState(null);
    const [vendors, setVendors] = useState([]);
    const [bestVendorId, setBestVendorId] = useState(null);

    const [showLogModal, setShowLogModal] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const priceForm = useForm({
        resolver: zodResolver(logPriceSchema),
        defaultValues: {
            price: undefined,
            supplierId: '',
            sourceType: 'MANUAL_ENTRY',
        },
    });

    useEffect(() => {
        Promise.all([fetchCatalogProducts(), fetchSuppliers()])
            .then(([prodList]) => {
            if (!selectedProductId && prodList.length > 0) {
                setSelectedProductId(prodList[0].id);
            }
            else if (prodList.length === 0) {
                setLoading(false);
            }
        })
            .catch((err) => {
            setError(extractErrorMessage(err));
            setLoading(false);
        });
    }, [fetchCatalogProducts, fetchSuppliers, selectedProductId, setSelectedProductId]);

    const loadPriceData = useCallback(async () => {
        if (!selectedProductId)
            return;
        setLoading(true);
        setError(null);
        try {
            const [histRes, vendRes] = await Promise.all([
                erpApi.getPriceHistory(selectedProductId, days),
                erpApi.getVendorComparison(selectedProductId),
            ]);
            setHistory(histRes.history);
            setAnalytics(histRes.analytics);
            setVendors(vendRes.vendors);
            setBestVendorId(vendRes.summary.bestVendorId);
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setLoading(false);
        }
    }, [selectedProductId, days]);

    useEffect(() => {
        loadPriceData();
    }, [loadPriceData]);

    async function onLogPriceSubmit(values) {
        try {
            await erpApi.logPrice({
                productId: selectedProductId,
                supplierId: values.supplierId || null,
                price: values.price,
                sourceType: values.sourceType,
            });
            setShowLogModal(false);
            priceForm.reset({ price: undefined, supplierId: '', sourceType: 'MANUAL_ENTRY' });
            invalidateDashboard();
            await loadPriceData();
        }
        catch (err) {
            alert(extractErrorMessage(err));
        }
    }

    const selectedProduct = products.find((p) => p.id === selectedProductId);
    const chartRows = history
        .filter((h) => !h.supplierId)
        .map((h) => ({
        date: h.recordedAt.slice(0, 10),
        price: h.price,
    }));

    return (<div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Market Price Intelligence</h1>
          <p className="text-sm opacity-70">
            Compare vendor quotes, monitor historical fluctuations, and log live market prices
          </p>
        </div>
        {canEdit && selectedProductId && (<button onClick={() => setShowLogModal(true)} className="btn btn-primary btn-sm gap-1.5">
            <Plus className="h-3.5 w-3.5"/>
            Log Market Price
          </button>)}
      </div>

      <div className="card border border-primary/30 bg-base-200 p-4 ring-1 ring-primary/15">
        <div className="flex flex-wrap items-center gap-3">
          <select value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} className="select select-bordered select-sm min-w-[260px] flex-1 font-semibold">
            {products.map((p) => (<option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>))}
          </select>
          <div className="join">
            {[30, 60, 90, 180].map((d) => (<button key={d} onClick={() => setDays(d)} className={`btn btn-sm join-item font-semibold ${days === d ? 'btn-primary' : 'btn-outline border-primary/40'}`}>
                {d}D
              </button>))}
          </div>
        </div>
      </div>

      {error && (<div role="alert" className="alert alert-error alert-soft text-xs">
          <span>{error}</span>
        </div>)}

      {loading && !analytics ? (<WaveLoader fullScreen label="Loading market price analytics..."/>) : (<>
      {analytics && (<div className="stats stats-vertical sm:stats-horizontal w-full border border-base-content/10 bg-base-200 shadow">
          <div className="stat">
            <div className="stat-title text-[11px] uppercase">Current Market Price</div>
            <div className="stat-value text-xl">
              {loading
                ? '----'
                : analytics.currentPrice !== null
                    ? `₹${analytics.currentPrice.toLocaleString('en-IN')}`
                    : '—'}
            </div>
            <div className="stat-desc">per {selectedProduct?.unit}</div>
          </div>
          <div className="stat">
            <div className="stat-title text-[11px] uppercase">{days}-Day Average</div>
            <div className="stat-value text-xl">
              {loading
                ? '----'
                : analytics.avgPrice !== null
                    ? `₹${analytics.avgPrice.toLocaleString('en-IN')}`
                    : '—'}
            </div>
          </div>
          <div className="stat">
            <div className="stat-title text-[11px] uppercase">Period Low / High</div>
            <div className="stat-value text-base">
              {loading
                ? '----'
                : `₹${analytics.minPrice?.toLocaleString('en-IN') ?? '—'} – ₹${analytics.maxPrice?.toLocaleString('en-IN') ?? '—'}`}
            </div>
          </div>
          <div className="stat">
            <div className="stat-title text-[11px] uppercase">{days}-Day Change</div>
            <div className={`stat-value text-xl ${loading ? 'opacity-60' : analytics.periodChangePct >= 0 ? 'text-success' : 'text-error'}`}>
              {loading
                ? '----'
                : `${analytics.periodChangePct >= 0 ? '+' : ''}${analytics.periodChangePct}%`}
            </div>
          </div>
        </div>)}

      <div className="card border border-base-content/10 bg-base-200 shadow">
        <div className="card-body p-5">
          <h2 className="card-title text-sm">Historical Market Price Trend ({days} Days)</h2>
          <div className="h-72 w-full">
            {loading ? (<div className="flex h-full w-full items-center justify-center">
                <WaveLoader label={`Loading ${days}-day price trend...`}/>
              </div>) : (<ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155"/>
                <XAxis dataKey="date" stroke="#94a3b8" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(5)}/>
                <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} domain={['auto', 'auto']} tickFormatter={(v) => `₹${v.toLocaleString('en-IN')}`}/>
                <Tooltip contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderRadius: '0.5rem',
                fontSize: '12px',
            }}/>
                <Line type="monotone" dataKey="price" stroke="#38bdf8" strokeWidth={2} dot={false}/>
              </LineChart>
            </ResponsiveContainer>)}
          </div>
        </div>
      </div>

      <div className="card border border-base-content/10 bg-base-200 shadow">
        <div className="card-body p-5">
          <h2 className="card-title text-sm">Multi-Vendor Price &amp; Stock Comparison</h2>
          <div className="overflow-x-auto">
            <table className="table table-zebra table-sm">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Region</th>
                  <th>Quoted Price</th>
                  <th>Stock Available</th>
                  <th>Availability</th>
                  <th>Reliability</th>
                  {canEdit && <th className="text-right">Action</th>}
                </tr>
              </thead>
              <tbody>
                {vendors.map((v) => (<tr key={v.supplierId}>
                    <td className="font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        {v.supplierName}
                        {v.supplierId === bestVendorId && (<span className="badge badge-success badge-soft badge-xs gap-1 font-semibold">
                            <Award className="h-3 w-3"/> Best Quote
                          </span>)}
                      </span>
                    </td>
                    <td className="opacity-70">{v.region}</td>
                    <td className="font-semibold">
                      {loading
                        ? '----'
                        : v.quotedPrice !== null
                            ? `₹${v.quotedPrice.toLocaleString('en-IN')}`
                            : '—'}
                    </td>
                    <td>
                      {loading ? '----' : `${v.availableQty} ${selectedProduct?.unit}`}
                    </td>
                    <td>
                      <StatusBadge status={v.availabilityStatus}/>
                    </td>
                    <td>{loading ? '----' : `${Math.round(v.reliabilityScore * 100)}%`}</td>
                    {canEdit && (<td className="text-right">
                        {!loading && v.quotedPrice !== null && (<button
                            type="button"
                            onClick={() => navigate('/purchase-orders', {
                              state: {
                                prefillPo: {
                                  productId: selectedProductId,
                                  supplierId: v.supplierId,
                                  unitPrice: v.quotedPrice,
                                  sourceSignal: 'MANUAL',
                                  notes: `Vendor quote from ${v.supplierName} (${v.region})`,
                                },
                              },
                            })}
                            className="btn btn-xs btn-outline border-primary/40 gap-1"
                          >
                            <ShoppingCart className="h-3 w-3 text-primary"/>
                            Order
                          </button>)}
                      </td>)}
                  </tr>))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      </>)}

      {showLogModal && (<dialog className="modal modal-open">
          <div className="modal-box border border-base-content/15 bg-base-200">
            <h3 className="text-lg font-bold">Log Market Price Point</h3>
            <form onSubmit={priceForm.handleSubmit(onLogPriceSubmit)} className="mt-4 space-y-3">
              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">
                  Price (INR per {selectedProduct?.unit})
                </legend>
                <input type="number" step="any" className="input input-bordered input-sm w-full" {...priceForm.register('price', { valueAsNumber: true })}/>
                {priceForm.formState.errors.price && (<p className="text-xs text-error">
                    {priceForm.formState.errors.price.message}
                  </p>)}
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">
                  Supplier (optional — leave empty for general market index)
                </legend>
                <select className="select select-bordered select-sm w-full" {...priceForm.register('supplierId')}>
                  <option value="">General Market Survey</option>
                  {suppliers.map((s) => (<option key={s.id} value={s.id}>
                      {s.name}
                    </option>))}
                </select>
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Source Type</legend>
                <select className="select select-bordered select-sm w-full" {...priceForm.register('sourceType')}>
                  <option value="MANUAL_ENTRY">MANUAL_ENTRY</option>
                  <option value="SUPPLIER_FEED">SUPPLIER_FEED</option>
                  <option value="MARKET_SURVEY">MARKET_SURVEY</option>
                </select>
              </fieldset>

              <div className="modal-action">
                <button type="button" onClick={() => setShowLogModal(false)} className="btn btn-ghost btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={priceForm.formState.isSubmitting} className="btn btn-primary btn-sm">
                  Save Price
                </button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setShowLogModal(false)}/>
        </dialog>)}
    </div>);
}
