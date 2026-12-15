import {
  Activity,
  BarChart3,
  Box,
  IndianRupee,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: BarChart3 },
  { to: '/products', label: 'Products & Inventory', icon: Box },
  { to: '/prices', label: 'Market Prices', icon: IndianRupee },
  { to: '/forecasts', label: 'Price Forecasting', icon: TrendingUp },
  { to: '/admin', label: 'System & Audit', icon: ShieldCheck },
];

export function Layout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  return (
    <div className="drawer lg:drawer-open min-h-screen bg-base-300">
      <input id="erp-drawer" type="checkbox" className="drawer-toggle" />

      <div className="drawer-content flex flex-col">
        <div className="navbar border-b border-base-content/10 bg-base-200 px-4 lg:hidden">
          <div className="flex-none">
            <label htmlFor="erp-drawer" aria-label="open sidebar" className="btn btn-square btn-ghost btn-sm">
              <Menu className="h-5 w-5" />
            </label>
          </div>
          <div className="flex flex-1 items-center gap-2 px-2">
            <Activity className="h-5 w-5 text-primary" />
            <span className="text-sm font-bold">PulseERP</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={toggleTheme} className="btn btn-ghost btn-circle btn-sm" title="Toggle theme">
              {theme === 'night' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button onClick={logout} className="btn btn-outline btn-xs">
              Sign Out
            </button>
          </div>
        </div>

        <main className="flex-1 p-5 md:p-7">
          <Outlet />
        </main>
      </div>

      <div className="drawer-side z-40">
        <label htmlFor="erp-drawer" aria-label="close sidebar" className="drawer-overlay" />
        <aside className="flex min-h-full w-64 flex-col border-r border-base-content/10 bg-base-200">
          <div className="flex items-center justify-between border-b border-base-content/10 px-5 py-5">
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
              onClick={toggleTheme}
              className="btn btn-ghost btn-circle btn-xs hidden lg:inline-flex"
              title="Toggle theme"
            >
              {theme === 'night' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <ul className="menu flex-1 gap-1 p-3 w-full">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/'}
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
            <button onClick={logout} className="btn btn-outline btn-sm w-full gap-2">
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
