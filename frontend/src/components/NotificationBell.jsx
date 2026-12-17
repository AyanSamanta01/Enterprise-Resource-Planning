import {
    Bell,
    CheckCheck,
    Info,
    Package,
    ShieldAlert,
    Target,
    TrendingDown,
    Volume2,
    VolumeX,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useErpStore } from '../store/erpStore';
import { useUiStore } from '../store/uiStore';
import {
    isNotificationSoundEnabled,
    playNotificationSound,
    setNotificationSoundEnabled,
} from '../utils/notificationSound';

function formatRelativeTime(isoDate) {
    if (!isoDate)
        return '';
    const diffMs = Date.now() - new Date(isoDate).getTime();
    const sec = Math.max(0, Math.floor(diffMs / 1000));
    if (sec < 60)
        return 'Just now';
    const min = Math.floor(sec / 60);
    if (min < 60)
        return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24)
        return `${hr}h ago`;
    const days = Math.floor(hr / 24);
    return `${days}d ago`;
}

function getNotificationStyle(type) {
    switch (type) {
        case 'LOWEST_PRICE_REACHED':
            return {
                Icon: TrendingDown,
                iconBg: 'bg-sky-500/15 text-sky-400 border-sky-400/35',
            };
        case 'PRICE_TARGET_REACHED':
            return {
                Icon: Target,
                iconBg: 'bg-emerald-500/15 text-emerald-400 border-emerald-400/35',
            };
        case 'ADMIN_ROLE_APPLICATION':
            return {
                Icon: ShieldAlert,
                iconBg: 'bg-amber-500/15 text-amber-400 border-amber-400/35',
            };
        case 'LOW_STOCK_ALERT':
        case 'PO_STATUS_UPDATE':
            return {
                Icon: Package,
                iconBg: 'bg-orange-500/15 text-orange-400 border-orange-400/35',
            };
        default:
            return {
                Icon: Info,
                iconBg: 'bg-indigo-500/15 text-indigo-400 border-indigo-400/35',
            };
    }
}

export function NotificationBell() {
    const navigate = useNavigate();
    const notifications = useErpStore((s) => s.notifications);
    const unreadCount = useErpStore((s) => s.unreadNotificationsCount);
    const loading = useErpStore((s) => s.notificationsLoading);
    const fetchNotifications = useErpStore((s) => s.fetchNotifications);
    const markNotificationRead = useErpStore((s) => s.markNotificationRead);
    const markAllNotificationsRead = useErpStore((s) => s.markAllNotificationsRead);
    const deleteNotification = useErpStore((s) => s.deleteNotification);
    const setSelectedProductId = useUiStore((s) => s.setSelectedProductId);

    const [open, setOpen] = useState(false);
    const [tab, setTab] = useState('all');
    const [soundEnabled, setSoundEnabled] = useState(() => isNotificationSoundEnabled());
    const containerRef = useRef(null);

    function handleToggleSound() {
        const next = !soundEnabled;
        setNotificationSoundEnabled(next);
        setSoundEnabled(next);
        if (next) {
            playNotificationSound('PRICE_TARGET_REACHED');
        }
    }

    useEffect(() => {
        if (!open)
            return;

        fetchNotifications();

        function handleClickOutside(event) {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        }
        function handleEscape(event) {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [open, fetchNotifications]);

    const visibleItems = tab === 'unread'
        ? notifications.filter((n) => !n.isRead)
        : notifications;

    async function handleItemClick(item) {
        if (!item.isRead) {
            await markNotificationRead(item.id);
        }
        if (item.metadata?.productId) {
            setSelectedProductId(item.metadata.productId);
        }
        setOpen(false);
        if (item.link) {
            navigate(item.link);
        }
    }

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                aria-label="Open notifications"
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen((prev) => !prev)}
                className={`clay-surface relative flex h-10 w-10 items-center justify-center rounded-2xl transition-all duration-200 hover:-translate-y-[1px] active:scale-[0.98] ${
                    open ? 'ring-2 ring-primary/50 text-primary' : ''
                }`}
            >
                <Bell className={`h-4 w-4 ${unreadCount > 0 ? 'text-primary' : 'opacity-80'}`} />
                {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-amber-500 px-1 text-[10px] font-bold text-white shadow-[0_2px_8px_rgba(244,63,94,0.6)]">
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {open && (
                <div
                    role="menu"
                    className="clay-popover animate-top-alert absolute right-0 z-50 mt-3 w-[340px] sm:w-96 p-3"
                >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-base-content/10">
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-bold">Notifications</span>
                            {unreadCount > 0 && (
                                <span className="badge badge-primary badge-xs font-bold">
                                    {unreadCount} new
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={handleToggleSound}
                                title={soundEnabled ? 'Notification sound on (click to mute)' : 'Notification sound muted (click to enable)'}
                                aria-label={soundEnabled ? 'Mute notification sound' : 'Enable notification sound'}
                                className={`btn btn-ghost btn-xs btn-square ${soundEnabled ? 'text-primary' : 'opacity-50'}`}
                            >
                                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                            </button>
                            {unreadCount > 0 && (
                                <button
                                    type="button"
                                    onClick={markAllNotificationsRead}
                                    className="btn btn-ghost btn-xs gap-1 text-[11px] text-primary"
                                >
                                    <CheckCheck className="h-3.5 w-3.5" />
                                    Mark all read
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setTab('all')}
                            className={`btn btn-xs rounded-xl ${tab === 'all' ? 'btn-primary' : 'btn-ghost opacity-70'}`}
                        >
                            All ({notifications.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('unread')}
                            className={`btn btn-xs rounded-xl ${tab === 'unread' ? 'btn-primary' : 'btn-ghost opacity-70'}`}
                        >
                            Unread ({unreadCount})
                        </button>
                    </div>

                    <div className="mt-2.5 max-h-80 space-y-2 overflow-y-auto pr-0.5">
                        {loading && notifications.length === 0 ? (
                            <div className="py-8 text-center text-xs opacity-65">
                                Loading notifications...
                            </div>
                        ) : visibleItems.length === 0 ? (
                            <div className="rounded-xl border border-base-content/10 bg-base-200 py-8 px-4 text-center">
                                <Bell className="mx-auto h-6 w-6 opacity-35" />
                                <p className="mt-2 text-xs font-semibold opacity-75">
                                    {tab === 'unread' ? 'All caught up!' : 'No notifications yet'}
                                </p>
                                <p className="mt-1 text-[11px] opacity-55">
                                    Set a Target Price or Lowest Rate alert on any product in Market Prices.
                                </p>
                            </div>
                        ) : (
                            visibleItems.map((item) => {
                                const { Icon, iconBg } = getNotificationStyle(item.type);
                                return (
                                    <div
                                        key={item.id}
                                        className={`group relative flex items-start gap-2.5 rounded-xl border p-2.5 transition-all duration-150 ${
                                            item.isRead
                                                ? 'border-base-content/10 bg-base-200 opacity-85 hover:opacity-100'
                                                : 'border-primary/45 bg-base-200 ring-1 ring-primary/25'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => handleItemClick(item)}
                                            className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                                        >
                                            <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${iconBg}`}>
                                                <Icon className="h-4 w-4" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5">
                                                    <p className="truncate text-xs font-bold">{item.title}</p>
                                                    {!item.isRead && (
                                                        <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                                                    )}
                                                </div>
                                                <p className="mt-0.5 text-[11px] leading-snug opacity-80 line-clamp-2">
                                                    {item.message}
                                                </p>
                                                <p className="mt-1 text-[10px] font-medium opacity-55">
                                                    {formatRelativeTime(item.createdAt)}
                                                </p>
                                            </div>
                                        </button>
                                        <button
                                            type="button"
                                            aria-label="Dismiss notification"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                deleteNotification(item.id);
                                            }}
                                            className="btn btn-ghost btn-xs btn-square h-6 w-6 min-h-6 opacity-50 hover:opacity-100 hover:text-error"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-base-content/10 flex items-center justify-between">
                        <button
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                navigate('/prices');
                            }}
                            className="btn btn-ghost btn-xs text-primary font-semibold w-full"
                        >
                            Manage Target Price &amp; Lowest-Rate Alerts →
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
