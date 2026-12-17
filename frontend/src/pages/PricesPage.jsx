import { zodResolver } from '@hookform/resolvers/zod';
import { Award, BellRing, Mail, Plus, ShoppingCart, Target, Trash2, TrendingDown } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, } from 'recharts';
import { z } from 'zod';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { StatusBadge } from '../components/StatusBadge';
import { WaveLoader } from '../components/WaveLoader';
import { useAuthRoles } from '../store/authStore';
import { useErpStore } from '../store/erpStore';
import { useToastStore } from '../store/toastStore';
import { useUiStore } from '../store/uiStore';

const logPriceSchema = z.object({
    price: z.number().positive('Price must be greater than 0'),
    supplierId: z.string().optional(),
    sourceType: z.enum(['MANUAL_ENTRY', 'SUPPLIER_FEED', 'MARKET_SURVEY']),
});

export function PricesPage() {
    const { canEdit } = useAuthRoles();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const products = useErpStore((s) => s.catalogProducts);
    const suppliers = useErpStore((s) => s.suppliers);
    const priceAlerts = useErpStore((s) => s.priceAlerts);
    const fetchCatalogProducts = useErpStore((s) => s.fetchCatalogProducts);
    const fetchSuppliers = useErpStore((s) => s.fetchSuppliers);
    const fetchPriceAlerts = useErpStore((s) => s.fetchPriceAlerts);
    const fetchNotifications = useErpStore((s) => s.fetchNotifications);
    const invalidateDashboard = useErpStore((s) => s.invalidateDashboard);
    const showToast = useToastStore((s) => s.showNotification);

    const selectedProductId = useUiStore((s) => s.selectedProductId);
    const setSelectedProductId = useUiStore((s) => s.setSelectedProductId);

    const [days, setDays] = useState(90);

    const [history, setHistory] = useState([]);
    const [analytics, setAnalytics] = useState(null);
    const [vendors, setVendors] = useState([]);
    const [bestVendorId, setBestVendorId] = useState(null);

    const [showLogModal, setShowLogModal] = useState(false);
    const [showAlertModal, setShowAlertModal] = useState(false);
    const [showAllUserAlerts, setShowAllUserAlerts] = useState(false);
    const [alertType, setAlertType] = useState('TARGET_PRICE');
    const [alertDirection, setAlertDirection] = useState('BELOW');
    const [alertTargetPrice, setAlertTargetPrice] = useState('');
    const [alertSupplierId, setAlertSupplierId] = useState('');
    const [alertNotifyEmail, setAlertNotifyEmail] = useState(true);
    const [savingAlert, setSavingAlert] = useState(false);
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
        const paramProductId = searchParams.get('productId');
        if (paramProductId && paramProductId !== selectedProductId) {
            setSelectedProductId(paramProductId);
        }
    }, [searchParams, selectedProductId, setSelectedProductId]);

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

    useEffect(() => {
        fetchPriceAlerts(showAllUserAlerts ? undefined : (selectedProductId || undefined));
    }, [fetchPriceAlerts, selectedProductId, showAllUserAlerts]);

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
            await Promise.all([
                loadPriceData(),
                fetchPriceAlerts(showAllUserAlerts ? undefined : selectedProductId),
                fetchNotifications(),
            ]);
            const recentlyAlerted = Date.now() - useErpStore.getState().lastRealtimeAlertAt < 2500;
            if (!recentlyAlerted) {
                showToast({
                    variant: 'success',
                    title: 'Market Price Logged',
                    message: `Recorded ₹${values.price.toLocaleString('en-IN')}. Active user alerts have been evaluated.`,
                    durationMs: 3500,
                });
            }
        }
        catch (err) {
            alert(extractErrorMessage(err));
        }
    }

    function openAlertModal() {
        setAlertType('TARGET_PRICE');
        setAlertDirection('BELOW');
        const suggested = analytics?.currentPrice
            ? Number((analytics.currentPrice * 0.97).toFixed(2))
            : '';
        setAlertTargetPrice(suggested ? String(suggested) : '');
        setAlertSupplierId('');
        setAlertNotifyEmail(true);
        setShowAlertModal(true);
    }

    async function handleCreateAlertSubmit(e) {
        e.preventDefault();
        if (!selectedProductId)
            return;
        const parsedTarget = alertType === 'TARGET_PRICE' ? Number(alertTargetPrice) : null;
        if (alertType === 'TARGET_PRICE' && (!parsedTarget || parsedTarget <= 0)) {
            showToast({
                variant: 'error',
                title: 'Invalid Target Price',
                message: 'Please enter a positive target price.',
                durationMs: 3500,
            });
            return;
        }
        setSavingAlert(true);
        try {
            const res = await erpApi.createPriceAlert({
                productId: selectedProductId,
                supplierId: alertSupplierId || null,
                alertType,
                direction: alertDirection,
                targetPrice: parsedTarget,
                notifyEmail: alertNotifyEmail,
            });
            setShowAlertModal(false);
            await Promise.all([
                fetchPriceAlerts(showAllUserAlerts ? undefined : selectedProductId),
                fetchNotifications(),
            ]);
            showToast({
                variant: res.triggeredImmediately ? 'success' : 'info',
                title: res.triggeredImmediately ? 'Target Already Reached!' : 'Price Alert Armed',
                message: res.triggeredImmediately
                    ? 'Current market rate already meets your target. A notification was added to your bell inbox.'
                    : alertType === 'LOWEST_RATE'
                        ? 'You will be notified in your top navbar & Gmail when this SKU hits a lowest rate.'
                        : `You will be notified when the price ${alertDirection === 'ABOVE' ? 'reaches or exceeds' : 'drops to or below'} ₹${parsedTarget.toLocaleString('en-IN')}.`,
                durationMs: 4500,
            });
        }
        catch (err) {
            showToast({
                variant: 'error',
                title: 'Could Not Save Alert',
                message: extractErrorMessage(err),
                durationMs: 4000,
            });
        }
        finally {
            setSavingAlert(false);
        }
    }

    async function handleToggleAlert(alertItem) {
        try {
            await erpApi.updatePriceAlert(alertItem.id, { isActive: !alertItem.isActive });
            await fetchPriceAlerts(showAllUserAlerts ? undefined : selectedProductId);
        }
        catch (err) {
            showToast({ variant: 'error', title: 'Update Failed', message: extractErrorMessage(err) });
        }
    }

    async function handleDeleteAlert(alertId) {
        try {
            await erpApi.deletePriceAlert(alertId);
            await fetchPriceAlerts(showAllUserAlerts ? undefined : selectedProductId);
        }
        catch (err) {
            showToast({ variant: 'error', title: 'Delete Failed', message: extractErrorMessage(err) });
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
        <div className="flex flex-wrap items-center gap-2">
          {selectedProductId && (<button type="button" onClick={openAlertModal} className="btn btn-outline border-primary/45 btn-sm gap-1.5">
              <BellRing className="h-3.5 w-3.5 text-primary"/>
              Set Price Alert
            </button>)}
          {canEdit && selectedProductId && (<button onClick={() => setShowLogModal(true)} className="btn btn-primary btn-sm gap-1.5">
              <Plus className="h-3.5 w-3.5"/>
              Log Market Price
            </button>)}
        </div>
      </div>

      <div className="card border border-primary/30 bg-base-200 p-4 ring-1 ring-primary/15">
        <div className="flex flex-wrap items-center gap-3">
          <select value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} className="select select-bordered select-sm min-w-[260px] flex-1 font-semibold">
            {products.map((p) => (<option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>))}
          </select>
          <div className="flex flex-wrap items-center gap-2">
            {[30, 60, 90, 180].map((d) => (<button key={d} onClick={() => setDays(d)} className={`btn btn-sm font-semibold ${days === d ? 'btn-primary' : 'btn-outline border-primary/40'}`}>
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
      <div id="price-alerts" className="card border border-base-content/10 bg-base-200 shadow">
        <div className="card-body p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="card-title text-sm">
                <BellRing className="h-4 w-4 text-primary"/>
                My Target Price &amp; Lowest-Rate Alerts
              </h2>
              <p className="text-xs opacity-65">
                Notifications go only to you when a tracked SKU hits your target rate or reaches its lowest price
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={() => setShowAllUserAlerts(false)} className={`btn btn-xs ${!showAllUserAlerts ? 'btn-primary' : 'btn-outline border-primary/35'}`}>
                  This Product
                </button>
                <button type="button" onClick={() => setShowAllUserAlerts(true)} className={`btn btn-xs ${showAllUserAlerts ? 'btn-primary' : 'btn-outline border-primary/35'}`}>
                  All My Alerts
                </button>
              </div>
              {selectedProductId && (<button type="button" onClick={openAlertModal} className="btn btn-primary btn-xs gap-1">
                  <Plus className="h-3.5 w-3.5"/>
                  New Alert
                </button>)}
            </div>
          </div>

          {priceAlerts.length === 0 ? (<div className="clay-surface rounded-xl p-5 text-center">
              <p className="text-xs font-semibold opacity-80">
                No personal price alerts configured {showAllUserAlerts ? 'yet' : `for ${selectedProduct?.name ?? 'this product'}`}.
              </p>
              <p className="mt-1 text-[11px] opacity-60">
                Click &ldquo;Set Price Alert&rdquo; to get notified instantly when prices reach your target value or hit a new low.
              </p>
            </div>) : (<div className="overflow-x-auto">
              <table className="table table-zebra table-sm">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Alert Rule</th>
                    <th>Supplier Scope</th>
                    <th>Delivery</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {priceAlerts.map((a) => (<tr key={a.id}>
                      <td className="font-semibold">
                        <div>{a.product?.name ?? 'Product'}</div>
                        <div className="text-[11px] font-normal opacity-60">{a.product?.sku}</div>
                      </td>
                      <td>
                        {a.alertType === 'LOWEST_RATE' ? (<span className="badge badge-info badge-soft badge-sm gap-1 font-semibold">
                            <TrendingDown className="h-3 w-3"/> Lowest Rate
                          </span>) : (<span className="badge badge-success badge-soft badge-sm gap-1 font-semibold">
                            <Target className="h-3 w-3"/> {a.direction === 'ABOVE' ? '≥' : '≤'} ₹{a.targetPrice?.toLocaleString('en-IN')}
                          </span>)}
                      </td>
                      <td className="text-xs opacity-75">
                        {a.supplier?.name ?? 'Any / Market Index'}
                      </td>
                      <td className="text-xs">
                        <span className="inline-flex items-center gap-1 opacity-80">
                          <BellRing className="h-3 w-3 text-primary"/> Bell
                          {a.notifyEmail && (<>
                              {' + '}
                              <Mail className="h-3 w-3 text-sky-400"/> Email
                            </>)}
                        </span>
                      </td>
                      <td>
                        <button type="button" onClick={() => handleToggleAlert(a)} className={`badge badge-sm font-semibold cursor-pointer ${a.isActive ? 'badge-success text-white' : 'badge-ghost opacity-65'}`}>
                          {a.isActive ? 'Active' : 'Paused'}
                        </button>
                        {a.lastTriggeredPrice !== null && (<div className="mt-0.5 text-[10px] opacity-60">
                            Last hit: ₹{a.lastTriggeredPrice.toLocaleString('en-IN')}
                          </div>)}
                      </td>
                      <td className="text-right">
                        <button type="button" aria-label="Delete alert" onClick={() => handleDeleteAlert(a.id)} className="btn btn-ghost btn-xs text-error">
                          <Trash2 className="h-3.5 w-3.5"/>
                        </button>
                      </td>
                    </tr>))}
                </tbody>
              </table>
            </div>)}
        </div>
      </div>
      </>)}

      {showAlertModal && (<dialog className="modal modal-open">
          <div className="modal-box border border-base-content/15 bg-base-200">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <BellRing className="h-4 w-4 text-primary"/>
              Set Personal Price Alert
            </h3>
            <p className="mt-1 text-xs opacity-70">
              {selectedProduct?.name} ({selectedProduct?.sku})
              {analytics?.currentPrice !== null && analytics?.currentPrice !== undefined && (<> · Current: <strong>₹{analytics.currentPrice.toLocaleString('en-IN')}</strong></>)}
              {analytics?.minPrice !== null && analytics?.minPrice !== undefined && (<> · {days}D Low: <strong>₹{analytics.minPrice.toLocaleString('en-IN')}</strong></>)}
            </p>
            <form onSubmit={handleCreateAlertSubmit} className="mt-4 space-y-3">
              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Alert Condition</legend>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setAlertType('TARGET_PRICE')} className={`btn btn-sm justify-start gap-2 ${alertType === 'TARGET_PRICE' ? 'btn-primary' : 'btn-outline border-base-content/20'}`}>
                    <Target className="h-3.5 w-3.5"/>
                    Target Price
                  </button>
                  <button type="button" onClick={() => setAlertType('LOWEST_RATE')} className={`btn btn-sm justify-start gap-2 ${alertType === 'LOWEST_RATE' ? 'btn-primary' : 'btn-outline border-base-content/20'}`}>
                    <TrendingDown className="h-3.5 w-3.5"/>
                    Lowest Rate
                  </button>
                </div>
              </fieldset>

              {alertType === 'TARGET_PRICE' ? (<div className="grid gap-3 sm:grid-cols-2">
                  <fieldset className="fieldset">
                    <legend className="fieldset-legend text-xs">Trigger When Price</legend>
                    <select value={alertDirection} onChange={(e) => setAlertDirection(e.target.value)} className="select select-bordered select-sm w-full">
                      <option value="BELOW">Drops to or below (≤)</option>
                      <option value="ABOVE">Rises to or above (≥)</option>
                    </select>
                  </fieldset>
                  <fieldset className="fieldset">
                    <legend className="fieldset-legend text-xs">
                      Interested / Target Price (₹/{selectedProduct?.unit})
                    </legend>
                    <input type="number" step="any" min="0.01" required value={alertTargetPrice} onChange={(e) => setAlertTargetPrice(e.target.value)} placeholder="e.g. 56000" className="input input-bordered input-sm w-full"/>
                  </fieldset>
                </div>) : (<div className="alert alert-info alert-soft text-xs py-2.5">
                  <span>
                    Automatically notifies <strong>only you</strong> whenever a newly recorded price matches or beats the historical lowest rate for this product.
                  </span>
                </div>)}

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Supplier Scope (Optional)</legend>
                <select value={alertSupplierId} onChange={(e) => setAlertSupplierId(e.target.value)} className="select select-bordered select-sm w-full">
                  <option value="">Any Supplier / Market Index</option>
                  {suppliers.map((s) => (<option key={s.id} value={s.id}>
                      {s.name} ({s.region})
                    </option>))}
                </select>
              </fieldset>

              <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs font-medium">
                <input type="checkbox" checked={alertNotifyEmail} onChange={(e) => setAlertNotifyEmail(e.target.checked)} className="checkbox checkbox-primary checkbox-xs"/>
                <span>Also notify me via email (Gmail) in addition to Top Navbar Bell</span>
              </label>

              <div className="modal-action">
                <button type="button" onClick={() => setShowAlertModal(false)} className="btn btn-ghost btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={savingAlert} className="btn btn-primary btn-sm">
                  {savingAlert ? 'Saving...' : 'Save Price Alert'}
                </button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setShowAlertModal(false)}/>
        </dialog>)}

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
