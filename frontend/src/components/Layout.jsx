import { Activity, BarChart3, Box, IndianRupee, Lock, LogOut, Settings, ShieldCheck, ShoppingCart, TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { API_BASE_URL, TOKEN_STORAGE_KEY } from '../api/client';
import { erpApi } from '../api/endpoints';
import { useAuthStore } from '../store/authStore';
import { useErpStore } from '../store/erpStore';
import { useToastStore } from '../store/toastStore';
import { useUiStore } from '../store/uiStore';
import { unlockNotificationAudio } from '../utils/notificationSound';
import { NotificationBell } from './NotificationBell';
import { UserProfileMenu } from './UserProfileMenu';

const NAV_ITEMS = [
    { to: '/', label: 'Dashboard', icon: BarChart3 },
    { to: '/products', label: 'Products & Inventory', icon: Box },
    { to: '/prices', label: 'Market Prices', icon: IndianRupee },
    { to: '/forecasts', label: 'Price Forecasting', icon: TrendingUp },
    { to: '/purchase-orders', label: 'Purchase Orders', icon: ShoppingCart },
    { to: '/admin', label: 'System & Audit', icon: ShieldCheck, adminOnly: true },
    { to: '/settings', label: 'Account Settings', icon: Settings },
];

export function Layout() {
    const user = useAuthStore((s) => s.user);
    const logout = useAuthStore((s) => s.logout);
    const pendingApprovalsCount = useErpStore((s) => s.pendingApprovalsCount);
    const fetchPendingApprovals = useErpStore((s) => s.fetchPendingApprovals);
    const fetchNotifications = useErpStore((s) => s.fetchNotifications);
    const receiveRealtimeNotification = useErpStore((s) => s.receiveRealtimeNotification);
    const markNotificationRead = useErpStore((s) => s.markNotificationRead);
    const setSelectedProductId = useUiStore((s) => s.setSelectedProductId);
    const showNotification = useToastStore((s) => s.showNotification);
    const clearNotification = useToastStore((s) => s.clearNotification);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const location = useLocation();
    const navigate = useNavigate();
    const isAdmin = user?.role === 'ADMIN';

    useEffect(() => {
        if (user?.role === 'ADMIN') {
            fetchPendingApprovals();
        }
    }, [user?.role, location.pathname, fetchPendingApprovals]);

    useEffect(() => {
        fetchNotifications();
    }, [location.pathname, fetchNotifications]);

    // Real-time Server-Sent Events (SSE) subscription for instant alerts & notifications
    useEffect(() => {
        if (!user?.id)
            return undefined;

        let es = null;
        let reconnectTimer = null;
        let cancelled = false;
        let retryDelayMs = 1500;

        function connectStream() {
            if (cancelled)
                return;
            const token = localStorage.getItem(TOKEN_STORAGE_KEY);
            if (!token)
                return;

            const streamUrl = `${API_BASE_URL}/notifications/stream?token=${encodeURIComponent(token)}`;
            es = new EventSource(streamUrl);

            es.addEventListener('connected', () => {
                retryDelayMs = 1500;
            });

            es.addEventListener('notification', (event) => {
                try {
                    const notif = JSON.parse(event.data);
                    const added = receiveRealtimeNotification(notif);
                    if (!added)
                        return;

                    const isAlertVariant = notif.type === 'ADMIN_ROLE_APPLICATION' || notif.type === 'LOW_STOCK_ALERT';
                    showNotification({
                        variant: isAlertVariant ? 'warning' : 'success',
                        title: notif.title,
                        message: notif.message,
                        durationMs: 5500,
                        actionLabel: notif.link ? 'View' : undefined,
                        onAction: notif.link
                            ? () => {
                                markNotificationRead(notif.id);
                                if (notif.metadata?.productId) {
                                    setSelectedProductId(notif.metadata.productId);
                                }
                                clearNotification();
                                navigate(notif.link);
                            }
                            : undefined,
                    });

                    if (notif.type === 'ADMIN_ROLE_APPLICATION') {
                        fetchPendingApprovals();
                    }
                }
                catch {
                    // Ignore malformed SSE payload
                }
            });

            es.onerror = () => {
                if (es) {
                    es.close();
                    es = null;
                }
                if (cancelled)
                    return;

                const waitMs = retryDelayMs;
                retryDelayMs = Math.min(15000, retryDelayMs * 2);
                reconnectTimer = window.setTimeout(async () => {
                    if (cancelled)
                        return;
                    // Refresh access token if expired via apiClient interceptor before reconnecting
                    await erpApi.me().catch(() => {});
                    connectStream();
                }, waitMs);
            };
        }

        connectStream();

        return () => {
            cancelled = true;
            if (reconnectTimer)
                window.clearTimeout(reconnectTimer);
            if (es)
                es.close();
        };
    }, [
        user?.id,
        receiveRealtimeNotification,
        showNotification,
        clearNotification,
        markNotificationRead,
        setSelectedProductId,
        navigate,
        fetchPendingApprovals,
    ]);

    useEffect(() => {
        const handleUnlock = () => unlockNotificationAudio();
        window.addEventListener('pointerdown', handleUnlock, { once: true });
        window.addEventListener('keydown', handleUnlock, { once: true });
        return () => {
            window.removeEventListener('pointerdown', handleUnlock);
            window.removeEventListener('keydown', handleUnlock);
        };
    }, []);

    useEffect(() => {
        if (!sidebarOpen) {
            return undefined;
        }
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setSidebarOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [sidebarOpen]);

    const activeNav = NAV_ITEMS.find((item) => item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to));

    return (<div className="erp-clay-shell flex min-h-screen flex-col">
      {/* Global Full-Width Claymorphism Top Navigation Bar */}
      <header className="navbar clay-card sticky top-0 z-50 h-16 min-h-16 w-full rounded-none border-x-0 border-t-0 px-4 md:px-6">
        <div className="flex flex-1 items-center gap-3">
          <button
            type="button"
            aria-label={sidebarOpen ? 'Close side navigation' : 'Open side navigation'}
            aria-expanded={sidebarOpen}
            aria-controls="erp-side-navbar"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className={`btn btn-square btn-ghost btn-sm rounded-xl transition-all duration-300 ${
              sidebarOpen
                ? 'border-primary/50 bg-primary/15 text-primary shadow-[0_0_16px_rgba(56,189,248,0.22)]'
                : 'hover:text-primary'
            }`}
          >
            <span className="relative flex h-4 w-5 items-center justify-center" aria-hidden="true">
              <span
                className={`absolute left-0 h-0.5 w-5 rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  sidebarOpen ? 'top-[7px] rotate-45' : 'top-0.5 rotate-0'
                }`}
              />
              <span
                className={`absolute left-0 top-[7px] h-0.5 w-5 rounded-full bg-current transition-all duration-200 ease-out ${
                  sidebarOpen ? 'scale-x-0 opacity-0' : 'scale-x-100 opacity-100'
                }`}
              />
              <span
                className={`absolute left-0 h-0.5 w-5 rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  sidebarOpen ? 'top-[7px] -rotate-45' : 'top-[13px] rotate-0'
                }`}
              />
            </span>
          </button>

          <NavLink to="/" onClick={() => setSidebarOpen(false)} className="flex items-center gap-2.5">
            <div className="clay-surface flex h-9 w-9 items-center justify-center rounded-xl text-primary">
              <Activity className="h-4 w-4"/>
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
          <NotificationBell />
          <UserProfileMenu />
        </div>
        <div key={location.pathname} className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] overflow-hidden" aria-hidden="true">
          <div className="animate-wave-sweep h-full w-full bg-gradient-to-r from-transparent via-cyan-400 via-sky-400 to-indigo-500 shadow-[0_0_10px_rgba(56,189,248,0.8)]"/>
        </div>
      </header>

      {/* Slide-out Full-Height Clay + Glass Side Navbar */}
      <div
        className={`fixed inset-x-0 top-16 bottom-0 z-40 ${
          sidebarOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        aria-hidden={!sidebarOpen}
      >
        <div
          onClick={() => setSidebarOpen(false)}
          className={`absolute inset-0 bg-slate-950/45 backdrop-blur-[3px] transition-opacity duration-300 ease-out ${
            sidebarOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <aside
          id="erp-side-navbar"
          className={`clay-card relative flex h-full w-64 flex-col rounded-none border-y-0 border-l-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarOpen ? 'translate-x-0 opacity-100' : '-translate-x-full opacity-90'
          }`}
        >
          <ul className="menu flex-1 gap-1 overflow-y-auto p-3 w-full">
            {NAV_ITEMS.map(({ to, label, icon: Icon, adminOnly }) => {
              const isLocked = Boolean(adminOnly && !isAdmin);

              if (isLocked) {
                return (<li key={to}>
                    <button
                      type="button"
                      aria-disabled="true"
                      title="Locked for Manager & Viewer accounts (Admin only)"
                      onClick={() => {
                        showNotification({
                          variant: 'error',
                          title: 'System & Audit Locked',
                          message: 'You are not eligible for that. Only ADMIN users can access System & Audit.',
                          durationMs: 4500,
                        });
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-medium opacity-55 cursor-not-allowed hover:bg-rose-500/10 hover:text-rose-300 transition-colors"
                    >
                      <Icon className="h-4 w-4 shrink-0"/>
                      <span className="flex-1">{label}</span>
                      <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400"/>
                    </button>
                  </li>);
              }

              return (<li key={to}>
                  <NavLink to={to} end={to === '/'} onClick={() => setSidebarOpen(false)} className={({ isActive }) => isActive ? 'active font-semibold text-primary' : 'font-medium opacity-80'}>
                    <Icon className="h-4 w-4 shrink-0"/>
                    <span className="flex-1">{label}</span>
                    {to === '/admin' && isAdmin && pendingApprovalsCount > 0 && (
                      <span className="badge badge-warning badge-xs font-bold">
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </NavLink>
                </li>);
            })}
          </ul>

          <div className="border-t border-base-content/10 p-4 space-y-3">
            <div className="clay-surface p-3">
              <p className="truncate text-xs font-semibold">{user?.name}</p>
              <p className="truncate text-[11px] opacity-65">{user?.email}</p>
              <span className="badge badge-primary badge-soft badge-xs mt-2 font-semibold uppercase">
                {user?.role}
              </span>
            </div>
            <button onClick={logout} className="liquid-shine-btn btn btn-sm w-full gap-2 rounded-2xl border border-rose-300/45 bg-gradient-to-r from-rose-600 via-red-600 to-rose-500 font-semibold text-white shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),inset_0_-3px_6px_rgba(136,19,55,0.45),0_8px_18px_rgba(225,29,72,0.35)] transition-all duration-300 hover:scale-[1.015] hover:brightness-110 active:scale-[0.99]">
              <LogOut className="h-3.5 w-3.5"/>
              Sign Out
            </button>
          </div>
          </aside>
      </div>

      <main className="flex-1 p-5 md:p-7">
        <div key={location.pathname} className="animate-page-enter">
          <Outlet />
        </div>
      </main>
    </div>);
}
