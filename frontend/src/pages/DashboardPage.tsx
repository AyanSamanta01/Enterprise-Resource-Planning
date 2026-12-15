import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  IndianRupee,
  Truck,
} from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { RecommendationBadge } from '../components/RecommendationBadge';
import { StatusBadge } from '../components/StatusBadge';
import { useErpStore } from '../store/erpStore';

export function DashboardPage() {
  const data = useErpStore((s) => s.dashboard);
  const loading = useErpStore((s) => s.dashboardLoading);
  const error = useErpStore((s) => s.dashboardError);
  const fetchDashboard = useErpStore((s) => s.fetchDashboard);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm opacity-70">
        <span className="loading loading-spinner loading-sm" />
        Loading ERP dashboard metrics...
      </div>
    );
  }
  if (error || !data) {
    return (
      <div role="alert" className="alert alert-error alert-soft text-sm">
        <span>{error ?? 'Failed to load dashboard'}</span>
      </div>
    );
  }

  const { kpis, lowStockProducts, topPriceMovers, recentAuditLogs } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Enterprise Operations Overview</h1>
          <p className="text-sm opacity-70">
            Real-time stock availability, market price movements, and ML procurement signals
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/products" className="btn btn-outline btn-sm">
            Manage Inventory
          </Link>
          <Link to="/forecasts" className="btn btn-primary btn-sm">
            Open ML Forecaster
          </Link>
        </div>
      </div>

      <div className="stats stats-vertical lg:stats-horizontal w-full border border-base-content/10 bg-base-200 shadow">
        <div className="stat">
          <div className="stat-figure text-primary">
            <Boxes className="h-6 w-6" />
          </div>
          <div className="stat-title text-xs uppercase">Catalog SKUs</div>
          <div className="stat-value text-2xl">{kpis.totalProducts}</div>
          <div className="stat-desc">
            <span className="text-success">{kpis.inStockCount} In Stock</span> ·{' '}
            <span className="text-warning">{kpis.lowStockCount} Low</span> ·{' '}
            <span className="text-error">{kpis.outOfStockCount} Out</span>
          </div>
        </div>

        <div className="stat">
          <div className="stat-figure text-success">
            <IndianRupee className="h-6 w-6" />
          </div>
          <div className="stat-title text-xs uppercase">Inventory Value</div>
          <div className="stat-value text-2xl">
            ₹{kpis.totalInventoryValue.toLocaleString('en-IN')}
          </div>
          <div className="stat-desc">Across {kpis.suppliersCount} verified suppliers</div>
        </div>

        <div className="stat">
          <div className="stat-figure text-warning">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="stat-title text-xs uppercase">Reorder Alerts</div>
          <div className="stat-value text-2xl text-warning">
            {kpis.lowStockCount + kpis.outOfStockCount}
          </div>
          <div className="stat-desc">At or below reorder threshold</div>
        </div>

        <div className="stat">
          <div className="stat-figure text-info">
            <Truck className="h-6 w-6" />
          </div>
          <div className="stat-title text-xs uppercase">ML Signals</div>
          <div className="stat-value text-2xl">
            {kpis.recommendationCounts.BUY_NOW +
              kpis.recommendationCounts.WAIT +
              kpis.recommendationCounts.HOLD}
          </div>
          <div className="stat-desc">
            {kpis.recommendationCounts.BUY_NOW} Buy · {kpis.recommendationCounts.WAIT} Wait ·{' '}
            {kpis.recommendationCounts.HOLD} Hold
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card border border-base-content/10 bg-base-200 shadow">
          <div className="card-body p-5">
            <h2 className="card-title text-sm">Low &amp; Out-of-Stock Alerts</h2>
            {lowStockProducts.length === 0 ? (
              <p className="text-xs opacity-70">
                All products are comfortably above reorder levels.
              </p>
            ) : (
              <div className="space-y-2.5">
                {lowStockProducts.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border border-base-content/10 bg-base-300/60 px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium">{item.name}</p>
                      <p className="text-xs opacity-70">
                        {item.sku} · Available: {item.availableQty} {item.unit} (Reorder:{' '}
                        {item.reorderLevel})
                      </p>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card border border-base-content/10 bg-base-200 shadow">
          <div className="card-body p-5">
            <h2 className="card-title text-sm">Latest Market Price Movers</h2>
            <div className="space-y-2.5">
              {topPriceMovers.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border border-base-content/10 bg-base-300/60 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium">{m.name}</p>
                    <p className="text-xs opacity-70">
                      {m.sku} · Current: ₹{m.latestPrice.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                        m.changePct >= 0 ? 'text-success' : 'text-error'
                      }`}
                    >
                      {m.changePct >= 0 ? (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" />
                      )}
                      {Math.abs(m.changePct)}%
                    </span>
                    <RecommendationBadge recommendation={m.recommendation} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card border border-base-content/10 bg-base-200 shadow">
        <div className="card-body p-5">
          <h2 className="card-title text-sm">Recent Audit Trail</h2>
          <div className="overflow-x-auto">
            <table className="table table-zebra table-xs">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {recentAuditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="opacity-70">{new Date(log.createdAt).toLocaleString()}</td>
                    <td className="font-mono text-[11px] text-primary">{log.action}</td>
                    <td>{log.entityType}</td>
                    <td>{log.user ? `${log.user.name} (${log.user.role})` : 'SYSTEM'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
