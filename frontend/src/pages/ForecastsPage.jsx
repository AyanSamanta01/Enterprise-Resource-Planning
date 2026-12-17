import { Activity, BrainCircuit, Download, RefreshCw, ShoppingCart, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { ForecastChart } from '../components/ForecastChart';
import { RecommendationBadge } from '../components/RecommendationBadge';
import { WaveLoader } from '../components/WaveLoader';
import { useAuthRoles } from '../store/authStore';
import { useErpStore } from '../store/erpStore';
import { useUiStore } from '../store/uiStore';

export function ForecastsPage() {
    const { canEdit } = useAuthRoles();
    const navigate = useNavigate();
    const products = useErpStore((s) => s.catalogProducts);
    const fetchCatalogProducts = useErpStore((s) => s.fetchCatalogProducts);
    const invalidateDashboard = useErpStore((s) => s.invalidateDashboard);

    const selectedProductId = useUiStore((s) => s.selectedProductId);
    const setSelectedProductId = useUiStore((s) => s.setSelectedProductId);
    const horizonDays = useUiStore((s) => s.forecastHorizonDays);
    const setHorizonDays = useUiStore((s) => s.setForecastHorizonDays);

    const [forecastData, setForecastData] = useState(null);
    const [accuracy, setAccuracy] = useState(null);
    const [loading, setLoading] = useState(false);
    const [training, setTraining] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [banner, setBanner] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        fetchCatalogProducts()
            .then((prodList) => {
            if (!selectedProductId && prodList.length > 0) {
                setSelectedProductId(prodList[0].id);
            }
        })
            .catch((err) => setError(extractErrorMessage(err)));
    }, [fetchCatalogProducts, selectedProductId, setSelectedProductId]);

    const loadForecast = useCallback(async () => {
        if (!selectedProductId)
            return;
        setLoading(true);
        setError(null);
        try {
            const [res, accRes] = await Promise.all([
                erpApi.getLatestForecast(selectedProductId, horizonDays),
                erpApi.getForecastAccuracy(selectedProductId, horizonDays).catch(() => null),
            ]);
            setForecastData(res);
            setAccuracy(accRes);
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setLoading(false);
        }
    }, [selectedProductId, horizonDays]);

    useEffect(() => {
        loadForecast();
    }, [loadForecast]);

    async function handleTrainProduct() {
        if (!selectedProductId)
            return;
        setTraining(true);
        setBanner(null);
        setError(null);
        try {
            const res = await erpApi.trainModels(selectedProductId);
            const first = res.results?.[0];
            setBanner(first
                ? `Trained ${first.model_name} (MAPE: ${first.metrics.mape}%, Directional Accuracy: ${first.metrics.directional_accuracy}%).`
                : 'Model training finished.');
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setTraining(false);
        }
    }

    async function handleGenerateForecast() {
        if (!selectedProductId)
            return;
        setGenerating(true);
        setBanner(null);
        setError(null);
        try {
            await erpApi.generateForecast(selectedProductId, horizonDays);
            invalidateDashboard();
            await loadForecast();
            setBanner(`Generated ${horizonDays}-day ML forecast and updated procurement signal.`);
        }
        catch (err) {
            setError(extractErrorMessage(err));
        }
        finally {
            setGenerating(false);
        }
    }

    return (<div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">ML Future Price Forecasting</h1>
          <p className="text-sm opacity-70">
            Walk-forward validated time-series models with confidence intervals &amp; procurement advice
          </p>
        </div>
        <button onClick={() => erpApi.downloadCsv('forecasts')} className="btn btn-outline btn-sm gap-1.5">
          <Download className="h-3.5 w-3.5"/>
          Export Forecasts CSV
        </button>
      </div>

      <div className="card border border-primary/30 bg-base-200 p-4 ring-1 ring-primary/15">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} className="select select-bordered select-sm min-w-[260px] font-semibold">
              {products.map((p) => (<option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>))}
            </select>

            <div className="flex flex-wrap items-center gap-2">
              {[7, 14, 30].map((h) => (<button key={h} onClick={() => setHorizonDays(h)} className={`btn btn-sm font-semibold ${horizonDays === h ? 'btn-primary' : 'btn-outline border-primary/40'}`}>
                  {h} Days
                </button>))}
            </div>
          </div>

          {canEdit && (<div className="flex flex-wrap gap-2">
              <button onClick={handleTrainProduct} disabled={training} className="btn btn-outline btn-sm gap-1.5">
                <BrainCircuit className="h-3.5 w-3.5 text-info"/>
                {training ? 'Training ML...' : 'Train / Retrain Model'}
              </button>
              <button onClick={handleGenerateForecast} disabled={generating} className="btn btn-primary btn-sm gap-1.5">
                {generating ? (<RefreshCw className="h-3.5 w-3.5 animate-spin"/>) : (<Sparkles className="h-3.5 w-3.5"/>)}
                {generating ? 'Forecasting...' : `Generate ${horizonDays}-Day Forecast`}
              </button>
            </div>)}
        </div>
      </div>

      {banner && (<div role="alert" className="alert alert-success alert-soft text-xs">
          <span>{banner}</span>
        </div>)}
      {error && (<div role="alert" className="alert alert-error alert-soft text-xs">
          <span>{error}</span>
        </div>)}

      {loading && !forecastData ? (<WaveLoader fullScreen label="Loading forecast series..."/>) : forecastData ? (<>
          <div className="stats stats-vertical lg:stats-horizontal w-full border border-base-content/10 bg-base-200 shadow">
            <div className="stat">
              <div className="stat-title text-[11px] uppercase">Current Price</div>
              <div className="stat-value text-xl">
                {loading
                ? '----'
                : forecastData.currentPrice !== null
                    ? `₹${forecastData.currentPrice.toLocaleString('en-IN')}`
                    : '—'}
              </div>
              <div className="stat-desc">per {forecastData.product.unit}</div>
            </div>
            <div className="stat">
              <div className="stat-title text-[11px] uppercase">Predicted ({horizonDays}D End)</div>
              <div className={`stat-value text-xl ${loading ? 'opacity-60' : 'text-primary'}`}>
                {loading
                ? '----'
                : forecastData.predictedEndPrice !== null
                    ? `₹${forecastData.predictedEndPrice.toLocaleString('en-IN')}`
                    : '—'}
              </div>
              <div className="stat-desc">
                Mean: {loading ? '----' : `₹${forecastData.predictedMeanPrice?.toLocaleString('en-IN') ?? '—'}`}
              </div>
            </div>
            <div className="stat">
              <div className="stat-title text-[11px] uppercase">Model &amp; Validation MAPE</div>
              <div className="stat-value truncate text-sm font-semibold">
                {loading ? '----' : (forecastData.modelName ?? 'Not Generated')}
              </div>
              <div className="stat-desc">
                MAPE: {loading ? '----' : forecastData.mape !== null ? `${forecastData.mape}%` : '—'}
              </div>
            </div>
            <div className="stat">
              <div className="stat-title text-[11px] uppercase">Procurement Signal</div>
              <div className="my-1 flex flex-wrap items-center gap-2">
                {loading ? (<span className="font-mono text-sm font-semibold opacity-60">----</span>) : (<RecommendationBadge recommendation={forecastData.recommendation}/>)}
                {canEdit && !loading && forecastData.recommendation && (<button
                    type="button"
                    onClick={() => navigate('/purchase-orders', {
                      state: {
                        prefillPo: {
                          productId: selectedProductId,
                          unitPrice: forecastData.currentPrice ?? undefined,
                          sourceSignal: forecastData.recommendation,
                          notes: forecastData.recommendationReason ?? '',
                        },
                      },
                    })}
                    className="btn btn-xs btn-outline border-primary/40 gap-1"
                  >
                    <ShoppingCart className="h-3 w-3 text-primary"/>
                    Create Draft PO
                  </button>)}
              </div>
              <div className="stat-desc whitespace-normal">
                {loading ? '----' : (forecastData.recommendationReason ?? 'Generate forecast to compute advice.')}
              </div>
            </div>
          </div>

          <div className="card border border-base-content/10 bg-base-200 shadow">
            <div className="card-body p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="card-title text-sm">
                  Historical vs. Predicted Price Trajectory ({forecastData.product.name})
                </h2>
                <div className="flex items-center gap-4 text-[11px] opacity-75">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-4 rounded bg-sky-400"/> Historical
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-4 rounded bg-purple-400"/> Forecast
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-4 rounded bg-indigo-500/30"/> Confidence Band
                  </span>
                </div>
              </div>
              {loading ? (<div className="flex h-80 w-full items-center justify-center">
                  <WaveLoader label={`Loading ${horizonDays}-day forecast trajectory...`}/>
                </div>) : (<ForecastChart history={forecastData.history ?? []} forecasts={forecastData.forecasts} unit={forecastData.product.unit}/>)}
            </div>
          </div>

          {accuracy && (<div className="card border border-base-content/10 bg-base-200 shadow">
              <div className="card-body p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-primary"/>
                    <h2 className="card-title text-sm">Live Model Accuracy &amp; Drift Monitor</h2>
                  </div>
                  <span className={`badge badge-sm font-semibold ${
                    loading
                      ? 'badge-ghost'
                      : accuracy.driftStatus === 'HEALTHY'
                          ? 'badge-success badge-soft'
                          : accuracy.driftStatus === 'DRIFT_WARNING'
                              ? 'badge-error badge-soft'
                              : 'badge-warning badge-soft'
                  }`}>
                    {loading ? '----' : accuracy.driftStatus.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="clay-surface p-3">
                    <p className="text-[11px] uppercase opacity-65">Trained Validation MAPE</p>
                    <p className="mt-1 text-base font-bold">
                      {loading ? '----' : accuracy.trainedMape !== null ? `${accuracy.trainedMape}%` : '—'}
                    </p>
                  </div>
                  <div className="clay-surface p-3">
                    <p className="text-[11px] uppercase opacity-65">Live Realized MAPE</p>
                    <p className="mt-1 text-base font-bold">
                      {loading ? '----' : accuracy.realizedMape !== null ? `${accuracy.realizedMape}%` : 'Awaiting actuals'}
                    </p>
                  </div>
                  <div className="clay-surface p-3">
                    <p className="text-[11px] uppercase opacity-65">Live Realized MAE</p>
                    <p className="mt-1 text-base font-bold">
                      {loading ? '----' : accuracy.realizedMae !== null ? `₹${accuracy.realizedMae.toLocaleString('en-IN')}` : '—'}
                    </p>
                  </div>
                  <div className="clay-surface p-3">
                    <p className="text-[11px] uppercase opacity-65">Overlapping Days Scored</p>
                    <p className="mt-1 text-base font-bold">
                      {loading ? '----' : accuracy.overlapCount}
                    </p>
                  </div>
                </div>
              </div>
            </div>)}

          {forecastData.forecasts.length > 0 && (<div className="card border border-base-content/10 bg-base-200 shadow">
              <div className="card-body p-5">
                <h2 className="card-title text-sm">Daily Forecast Breakdown</h2>
                <div className="max-h-72 overflow-y-auto">
                  <table className="table table-zebra table-xs">
                    <thead>
                      <tr>
                        <th>Target Date</th>
                        <th>Predicted Price</th>
                        <th>Lower Bound (10th)</th>
                        <th>Upper Bound (90th)</th>
                        <th>Signal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {forecastData.forecasts.map((f) => (<tr key={f.id}>
                          <td className="font-mono">{loading ? '----' : f.targetDate.slice(0, 10)}</td>
                          <td className="font-semibold">
                            {loading ? '----' : `₹${f.predictedPrice.toLocaleString('en-IN')}`}
                          </td>
                          <td className="opacity-70">{loading ? '----' : `₹${f.lowerBound.toLocaleString('en-IN')}`}</td>
                          <td className="opacity-70">{loading ? '----' : `₹${f.upperBound.toLocaleString('en-IN')}`}</td>
                          <td>
                            {loading ? (<span className="font-mono opacity-60">----</span>) : (<RecommendationBadge recommendation={f.recommendation}/>)}
                          </td>
                        </tr>))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>)}
        </>) : null}
    </div>);
}
