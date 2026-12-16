import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Lock, X } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { WaveLoader } from './components/WaveLoader';
import { AccountSettingsPage } from './pages/AccountSettingsPage';
import { AdminPage } from './pages/AdminPage';
import { DashboardPage } from './pages/DashboardPage';
import { ForecastsPage } from './pages/ForecastsPage';
import { LoginPage } from './pages/LoginPage';
import { PricesPage } from './pages/PricesPage';
import { ProductsPage } from './pages/ProductsPage';
import { PurchaseOrdersPage } from './pages/PurchaseOrdersPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { useAuthStore } from './store/authStore';
import { useToastStore } from './store/toastStore';
import { useUiStore } from './store/uiStore';

function ProtectedRoute({ children }) {
    const user = useAuthStore((s) => s.user);
    const loading = useAuthStore((s) => s.loading);

    if (loading) {
        return <WaveLoader fullScreen size="lg" label="Restoring ERP session..." className="min-h-screen bg-base-300"/>;
    }
    if (!user) {
        return <Navigate to="/login" replace/>;
    }
    return <>{children}</>;
}

function TopNotificationBanner() {
    const notification = useToastStore((s) => s.notification);
    const clearNotification = useToastStore((s) => s.clearNotification);

    if (!notification)
        return null;

    const variant = notification.variant ?? 'success';
    const isError = variant === 'error';
    const isWarning = variant === 'warning';

    const borderClass = isError
        ? 'border-rose-400/55'
        : isWarning
            ? 'border-amber-400/55'
            : 'border-emerald-400/45';

    const badgeClass = isError
        ? 'border-rose-300/45 bg-rose-500/20 text-rose-300'
        : isWarning
            ? 'border-amber-300/45 bg-amber-500/20 text-amber-300'
            : 'border-emerald-300/40 bg-emerald-500/20 text-emerald-300';

    const actionClass = isError
        ? 'border-rose-300/40 bg-rose-500/25 hover:bg-rose-500/40'
        : isWarning
            ? 'border-amber-300/40 bg-amber-500/25 hover:bg-amber-500/40'
            : 'border-emerald-300/40 bg-emerald-500/25 hover:bg-emerald-500/40';

    const IconComponent = isError ? Lock : isWarning ? AlertTriangle : CheckCircle2;

    return (<div key={notification.id} role="alert" aria-live="polite" className="animate-top-alert pointer-events-auto fixed top-4 left-1/2 z-[100] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2">
      <div className={`flex items-center justify-between gap-3 rounded-2xl border ${borderClass} bg-slate-900/90 px-4 py-3 text-white shadow-[0_16px_44px_rgba(2,6,23,0.6),inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-xl`}>
        <div className="flex min-w-0 items-center gap-3">
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${badgeClass}`}>
            <IconComponent className="h-5 w-5"/>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">{notification.title}</p>
            <p className="text-xs text-slate-200/90">{notification.message}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {notification.actionLabel && notification.onAction && (<button type="button" onClick={notification.onAction} className={`btn btn-xs rounded-lg border ${actionClass} text-white`}>
              {notification.actionLabel}
            </button>)}
          <button type="button" aria-label="Close notification" onClick={clearNotification} className="btn btn-circle btn-ghost btn-xs text-slate-300 hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4"/>
          </button>
        </div>
      </div>
    </div>);
}

export function App() {
    const initAuth = useAuthStore((s) => s.initAuth);
    const theme = useUiStore((s) => s.theme);

    useEffect(() => {
        initAuth();
    }, [initAuth]);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
    }, [theme]);

    return (<BrowserRouter>
      <TopNotificationBanner />
      <Routes>
        <Route path="/login" element={<LoginPage initialMode="login"/>}/>
        <Route path="/register" element={<LoginPage initialMode="register"/>}/>
        <Route path="/verify-email" element={<VerifyEmailPage />}/>
        <Route path="/" element={<ProtectedRoute>
              <Layout />
            </ProtectedRoute>}>
          <Route index element={<DashboardPage />}/>
          <Route path="products" element={<ProductsPage />}/>
          <Route path="prices" element={<PricesPage />}/>
          <Route path="forecasts" element={<ForecastsPage />}/>
          <Route path="purchase-orders" element={<PurchaseOrdersPage />}/>
          <Route path="admin" element={<AdminPage />}/>
          <Route path="settings" element={<AccountSettingsPage />}/>
        </Route>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </BrowserRouter>);
}

export default App;
