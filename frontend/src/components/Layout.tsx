import {
  Activity,
  BarChart3,
  Box,
  IndianRupee,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { UserProfileMenu } from './UserProfileMenu';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: BarChart3 },
  { to: '/products', label: 'Products & Inventory', icon: Box },
  { to: '/prices', label: 'Market Prices', icon: IndianRupee },
  { to: '/forecasts', label: 'Price Forecasting', icon: TrendingUp },
  { to: '/admin', label: 'System & Audit', icon: ShieldCheck },
  { to: '/settings', label: 'Account Settings', icon: Settings },
];

export function Layout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const activeNav = NAV_ITEMS.find((item) =>
    item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
  );

  return (
    <div className="drawer min-h-screen bg-base-300">
      <input
        id="erp-drawer"
        type="checkbox"
        className="drawer-toggle"
        checked={sidebarOpen}
        onChange={(e) => setSidebarOpen(e.target.checked)}
      />

      <div className="drawer-content flex flex-col">
        {/* Global Top Navigation Bar */}
        <header className="navbar sticky top-0 z-30 border-b border-base-content/10 bg-base-200/85 px-4 backdrop-blur-xl">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              aria-label="Toggle side navigation"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="btn btn-square btn-ghost btn-sm border border-base-content/15 bg-base-300/60 hover:border-primary/40 hover:bg-primary/15"
            >
              <Menu className="h-5 w-5" />
            </button>

            <NavLink to="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/30">
                <Activity className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <span className="text-sm font-bold tracking-tight">PulseERP</span>
                <span className="hidden text-[11px] opacity-60 sm:inline">
                  {' '}
                  · {activeNav?.label ?? 'Workspace'}
                </span>
              </div>
            </NavLink>
          </div>

          <div className="flex items-center gap-2.5">
            <UserProfileMenu />
          </div>
        </header>

        <main className="flex-1 p-5 md:p-7">
          <Outlet />
        </main>
      </div>

      <div className="drawer-side z-40">
        <label
          htmlFor="erp-drawer"
          aria-label="close sidebar"
          className="drawer-overlay"
          onClick={() => setSidebarOpen(false)}
        />
        <aside className="flex min-h-full w-64 flex-col border-r border-base-content/10 bg-base-200/95 backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-base-content/10 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/30">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold tracking-tight">PulseERP</p>
                <p className="text-[11px] opacity-65">Market &amp; ML Forecasting</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close side navigation"
              onClick={() => setSidebarOpen(false)}
              className="btn btn-ghost btn-circle btn-xs"
              title="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <ul className="menu flex-1 gap-1 p-3 w-full">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/'}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    isActive ? 'active font-semibold text-primary' : 'font-medium opacity-80'
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="border-t border-base-content/10 p-4 space-y-3">
            <div className="card bg-base-300/70 p-3 border border-base-content/10">
              <p className="truncate text-xs font-semibold">{user?.name}</p>
              <p className="truncate text-[11px] opacity-65">{user?.email}</p>
              <span className="badge badge-primary badge-soft badge-xs mt-2 font-semibold uppercase">
                {user?.role}
              </span>
            </div>
            <button
              onClick={logout}
              className="liquid-shine-btn btn btn-sm w-full gap-2 rounded-xl border border-rose-300/45 bg-gradient-to-r from-rose-600 via-red-600 to-rose-500 font-semibold text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_8px_22px_rgba(225,29,72,0.35)] transition-all duration-300 hover:scale-[1.015] hover:brightness-110 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_10px_28px_rgba(244,63,94,0.55)] active:scale-[0.99]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
