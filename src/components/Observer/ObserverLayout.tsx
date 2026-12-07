import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CalendarDays,
  CloudOff,
  Crosshair,
  CircleHelp,
  Ellipsis,
  FileText,
  Home,
  LocateFixed,
  LogOut,
  Map,
  MapPin,
  Menu,
  Radio,
  RefreshCw,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useSyncStore } from '../../store/useSyncStore';
import { ThemeToggle } from '../UI/ThemeToggle';
import { ObserverNotificationMonitor } from '../../features/Observer/ObserverNotificationMonitor';

interface ObserverLayoutProps {
  title?: string;
  subtitle?: string;
  backTo?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  children: React.ReactNode;
}

const OBSERVER_NAV = [
  { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: Home, href: '/dashboard' },
  { id: 'assignment', label: 'My Polling Unit', shortLabel: 'Unit', icon: MapPin, href: '/assignment' },
  { id: 'elections', label: 'Elections', shortLabel: 'Elections', icon: CalendarDays, href: '/observer/elections' },
  { id: 'map', label: 'Service Map', shortLabel: 'Map', icon: Map, href: '/observer/map' },
  { id: 'notifications', label: 'Inbox', shortLabel: 'Inbox', icon: Bell, href: '/observer/notifications' },
  { id: 'reports', label: 'My Reports', shortLabel: 'Reports', icon: FileText, href: '/observer/reports' },
  { id: 'verify', label: 'Verify PU Location', shortLabel: 'Verify', icon: Crosshair, href: '/register-polling-unit' },
  { id: 'checkin', label: 'On-Site Check-In', shortLabel: 'Check-In', icon: LocateFixed, href: '/checkin' },
  { id: 'report', label: 'Report Incident', shortLabel: 'Report', icon: AlertTriangle, href: '/report' },
  { id: 'monitoring', label: 'Live Monitoring', shortLabel: 'Live', icon: Radio, href: '/election-monitoring' },
  { id: 'settings', label: 'Settings & Privacy', shortLabel: 'Settings', icon: Settings, href: '/observer/settings' },
  { id: 'help', label: 'Help & Troubleshooting', shortLabel: 'Help', icon: CircleHelp, href: '/observer/help' },
];

const MOBILE_NAV_IDS = new Set(['overview', 'assignment', 'map', 'notifications']);

const isNavItemActive = (pathname: string, href: string) =>
  pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`));

export const ObserverLayout: React.FC<ObserverLayoutProps> = ({
  title = 'Field Operations',
  subtitle = 'OBSERVER CONSOLE',
  backTo,
  onRefresh,
  isRefreshing = false,
  children,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { isOnline, pendingCount, isSyncing } = useSyncStore();
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const primaryNavItems = OBSERVER_NAV.filter((item) => MOBILE_NAV_IDS.has(item.id));
  const hiddenNavItems = OBSERVER_NAV.filter((item) => !MOBILE_NAV_IDS.has(item.id));
  const moreIsActive = hiddenNavItems.some((item) => isNavItemActive(location.pathname, item.href));

  const initials = (user?.name || 'O')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleSignOut = () => {
    logout();
    navigate('/login');
  };

  const closeMobileNav = () => {
    setMobileNavOpen(false);
    window.requestAnimationFrame(() => menuButtonRef.current?.focus());
  };

  useEffect(() => {
    if (!mobileNavOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    mobileDrawerRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
        window.requestAnimationFrame(() => menuButtonRef.current?.focus());
        return;
      }

      if (event.key === 'Tab') {
        const focusableItems = mobileDrawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusableItems?.length) return;
        const firstItem = focusableItems[0];
        const lastItem = focusableItems[focusableItems.length - 1];
        if (event.shiftKey && document.activeElement === firstItem) {
          event.preventDefault();
          lastItem.focus();
        } else if (!event.shiftKey && document.activeElement === lastItem) {
          event.preventDefault();
          firstItem.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileNavOpen]);

  const renderNavItems = (onNavigate?: () => void) => OBSERVER_NAV.map((item) => {
    const active = isNavItemActive(location.pathname, item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.id}
        to={item.href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition-all ${
          active
            ? 'bg-blue-600/20 text-white border border-blue-500/40 shadow-[0_0_16px_rgba(37,99,235,0.18)]'
            : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent'
        }`}
      >
        <Icon size={18} className={active ? 'text-sky-400' : 'text-slate-500'} aria-hidden="true" />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  });

  return (
    <div className="min-h-screen bg-[#07111f] text-slate-100 flex">
      <ObserverNotificationMonitor />
      {/* ── Desktop Sidebar ──────────────────────────────────────────────── */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#09182a]/95 backdrop-blur-xl sticky top-0 h-screen">
        <div className="p-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-700 text-lg font-black text-white shadow-lg shadow-blue-600/30">
              E
            </div>
            <div className="min-w-0">
              <p className="text-base font-black tracking-tight text-white leading-tight">ElectWatch</p>
              <p className="text-[11px] font-bold uppercase tracking-widest text-sky-400">Field Operations</p>
            </div>
          </div>
        </div>

        <div className="px-4 pt-5 pb-2">
          <p className="px-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">
            Observer Workspace
          </p>
        </div>

        <nav aria-label="Observer workspace" className="flex-1 overflow-y-auto px-3 space-y-1">
          {renderNavItems()}
        </nav>

        <div className="p-4 space-y-3 border-t border-slate-800/80 bg-slate-950/30">
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-950/20 px-3 py-2.5">
            <ShieldCheck size={16} className="text-emerald-400 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-emerald-200 leading-tight">Encrypted Session</p>
              <p className="text-[11px] text-emerald-400/80 truncate">Offline queue protected</p>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold text-white">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-white leading-tight">{user?.name ?? 'Observer'}</p>
              <p className="truncate text-xs text-slate-400">{user?.state_name ?? 'Field Observer'}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
            >
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main Content Column ──────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#081322]/90 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open observer navigation"
                aria-controls="observer-mobile-navigation"
                aria-expanded={mobileNavOpen}
                className="flex lg:hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/80 text-slate-200 hover:bg-slate-800 transition-colors"
              >
                <Menu size={19} aria-hidden="true" />
              </button>
              {backTo && (
                <button
                  type="button"
                  onClick={() => navigate(backTo)}
                  aria-label="Go back"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/80 text-slate-200 hover:bg-slate-800 transition-colors"
                >
                  <ArrowLeft size={18} aria-hidden="true" />
                </button>
              )}
              <div className="flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-700 text-base font-black text-white">
                E
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-sky-400 leading-none">
                  {subtitle}
                </p>
                <h1 className="truncate text-base sm:text-lg font-bold text-white mt-1 leading-none">
                  {title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {pendingCount > 0 && (
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300">
                  {isSyncing ? 'Syncing…' : `${pendingCount} Queued`}
                </span>
              )}

              <span
                role="status"
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${
                  isOnline
                    ? 'border-emerald-500/30 bg-emerald-950/60 text-emerald-300'
                    : 'border-amber-500/30 bg-amber-950/60 text-amber-300'
                }`}
              >
                {isOnline ? <Radio size={13} className="animate-pulse" /> : <CloudOff size={13} />}
                <span>{isOnline ? 'Online' : 'Offline'}</span>
              </span>

              <ThemeToggle compact />

              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isRefreshing}
                  aria-label="Refresh field data"
                  title="Refresh field data"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/80 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                >
                  <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="flex lg:hidden h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/80 text-slate-300 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
              >
                <LogOut size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {mobileNavOpen && (
          <div className="fixed inset-0 z-[60] lg:hidden">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Close observer navigation"
              onClick={closeMobileNav}
              className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
            />
            <aside
              id="observer-mobile-navigation"
              ref={mobileDrawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Observer navigation"
              className="relative flex h-full w-80 max-w-[85vw] flex-col border-r border-slate-700/80 bg-[#09182a] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800/80 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-700 text-lg font-black text-white">
                    E
                  </div>
                  <div>
                    <p className="text-sm font-black text-white">ElectWatch</p>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-sky-400">Field Operations</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeMobileNav}
                  aria-label="Close observer navigation"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800"
                >
                  <X size={19} aria-hidden="true" />
                </button>
              </div>

              <div className="px-4 pt-5 pb-2">
                <p className="px-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">Observer Workspace</p>
              </div>
              <nav aria-label="Observer workspace" className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
                {renderNavItems(() => setMobileNavOpen(false))}
              </nav>

              <div className="space-y-3 border-t border-slate-800/80 bg-slate-950/30 p-4">
                <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-950/20 px-3 py-2.5">
                  <ShieldCheck size={16} className="shrink-0 text-emerald-400" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-200">Encrypted Session</p>
                    <p className="truncate text-[11px] text-emerald-400/80">Offline queue protected</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold text-white">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">{user?.name ?? 'Observer'}</p>
                    <p className="truncate text-xs text-slate-400">{user?.state_name ?? 'Field Observer'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    aria-label="Sign out"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <LogOut size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* ── Mobile Bottom Navigation ─────────────────────────────────────── */}
      <nav
        aria-label="Mobile observer navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-[#081322]/95 backdrop-blur-xl lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="relative flex h-16 items-stretch">
          {primaryNavItems.map((item) => {
            const active = isNavItemActive(location.pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                to={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold transition-colors ${
                  active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon size={19} aria-hidden="true" />
                <span className="max-w-full truncate">{item.shortLabel}</span>
              </Link>
            );
          })}
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            aria-label={moreOpen ? 'Close more navigation options' : 'More navigation options'}
            onClick={() => setMoreOpen((open) => !open)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setMoreOpen(false);
            }}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold transition-colors ${
              moreIsActive || moreOpen ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Ellipsis size={19} aria-hidden="true" />
            <span>More</span>
          </button>
          {moreOpen && (
            <div
              role="menu"
              aria-label="More observer navigation options"
              className="absolute bottom-full right-2 mb-2 min-w-48 overflow-hidden rounded-xl border border-slate-700 bg-[#09182a] p-1 shadow-xl"
            >
              {hiddenNavItems.map((item) => {
                const active = isNavItemActive(location.pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    role="menuitem"
                    to={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMoreOpen(false)}
                    className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${
                      active ? 'bg-blue-600/20 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon size={17} aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </nav>
    </div>
  );
};
