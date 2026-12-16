import {
  CheckCircle2,
  ChevronDown,
  LogOut,
  Settings,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';
import { ThemeSlideToggle } from './ThemeSlideToggle';

function getFirstLetter(name?: string): string {
  const first = name?.trim().charAt(0);
  return first ? first.toUpperCase() : 'U';
}

export function UserProfileMenu() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const theme = useUiStore((s) => s.theme);
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  return (
    <div ref={menuContainerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((prev) => !prev)}
        className="btn btn-ghost btn-sm h-10 gap-2 rounded-2xl border border-base-content/15 bg-base-300/65 px-2.5 hover:border-primary/45 hover:bg-base-300"
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500/25 to-indigo-500/25 text-xs font-bold text-primary ring-1 ring-primary/35">
          {user?.name ? getFirstLetter(user.name) : <UserIcon className="h-4 w-4" />}
        </div>
        {user && (
          <div className="hidden text-left leading-tight sm:block">
            <p className="max-w-[120px] truncate text-xs font-semibold">{user.name}</p>
            <p className="text-[10px] font-medium uppercase tracking-wider opacity-65">
              {user.role}
            </p>
          </div>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 opacity-70 transition-transform duration-200 ${
            menuOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="animate-top-alert absolute right-0 z-50 mt-2.5 w-72 rounded-2xl border border-base-content/15 bg-base-200/95 p-3 shadow-[0_20px_50px_rgba(2,6,23,0.45)] backdrop-blur-xl"
        >
          {/* User Identity Header */}
          <div className="flex items-center gap-3 rounded-xl border border-base-content/10 bg-base-300/70 p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500/30 to-indigo-500/30 text-sm font-bold text-primary ring-1 ring-primary/35">
              {user?.name ? getFirstLetter(user.name) : <UserIcon className="h-4 w-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{user?.name ?? 'ERP User'}</p>
              <p className="truncate text-[11px] opacity-70">{user?.email}</p>
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className="badge badge-primary badge-soft badge-xs font-semibold uppercase">
                  {user?.role}
                </span>
                {user?.isEmailVerified && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-success">
                    <CheckCircle2 className="h-3 w-3" />
                    Verified
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* User Action Items */}
          <div className="mt-2.5 space-y-1">
            <div className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium">
              <div>
                <p className="font-semibold">Appearance</p>
                <p className="text-[10px] opacity-65">
                  {theme === 'night' ? 'Dark Mode' : 'Light Mode'}
                </p>
              </div>
              <ThemeSlideToggle />
            </div>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                navigate('/settings');
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition hover:bg-base-300"
            >
              <Settings className="h-4 w-4 text-primary" />
              <span>Account Settings</span>
            </button>

            {user?.role === 'ADMIN' && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/admin');
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition hover:bg-base-300"
              >
                <ShieldCheck className="h-4 w-4 text-sky-400" />
                <span>System &amp; Role Management</span>
              </button>
            )}
          </div>

          <div className="my-2.5 h-px bg-base-content/10" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              logout();
            }}
            className="liquid-shine-btn btn btn-sm w-full gap-2 rounded-xl border border-rose-300/45 bg-gradient-to-r from-rose-600 via-red-600 to-rose-500 font-semibold text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_8px_22px_rgba(225,29,72,0.35)] transition-all duration-300 hover:scale-[1.015] hover:brightness-110 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_10px_28px_rgba(244,63,94,0.55)] active:scale-[0.99]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}
