import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
  Radio,
  RefreshCw,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useSyncStore } from '../../store/useSyncStore';
import { ThemeToggle } from '../UI/ThemeToggle';
import { ObserverNotificationMonitor } from '../../features/Observer/ObserverNotificationMonitor';
import { observerAPI } from '../../features/Observer/api';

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

const iconButton =
  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white';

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
  const userId = useAuthStore((s) => s.user?.id);
  const logout = useAuthStore((s) => s.logout);
  const { isOnline, pendingCount, isSyncing } = useSyncStore();
  const [moreOpen, setMoreOpen] = useState(false);

  const inbox = useQuery({
    queryKey: ['observer', 'inbox', userId],
    queryFn: () => observerAPI.inbox(),
    refetchInterval: 60_000,
    enabled: userId !== undefined,
  });
  const unreadCount = inbox.data?.unread_count ?? 0;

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

  const renderNavItems = () =>
    OBSERVER_NAV.map((item) => {
      const active = isNavItemActive(location.pathname, item.href);
      const Icon = item.icon;
      return (
        <Link
          key={item.id}
          to={item.href}
          aria-current={active ? 'page' : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-xl border px-3.5 py-3 text-sm font-semibold transition-all ${
            active
              ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-600/20 dark:text-white dark:shadow-[0_0_16px_rgba(37,99,235,0.18)]'
              : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
          }`}
        >
          <Icon
            size={18}
            className={active ? 'text-blue-600 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500'}
            aria-hidden="true"
          />
          <span className="truncate">{item.label}</span>
        </Link>
      );
    });

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#07111f] dark:text-slate-100">
      <ObserverNotificationMonitor />

      {/* ── Desktop Sidebar ──────────────────────────────────────────────── */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex dark:border-slate-800/80 dark:bg-[#09182a]/95 dark:backdrop-blur-xl">
        <div className="border-b border-slate-200 p-5 dark:border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-700 text-lg font-black text-white shadow-lg shadow-blue-600/30">
              E
            </div>
            <div className="min-w-0">
              <p className="text-base font-black leading-tight tracking-tight text-slate-900 dark:text-white">ElectWatch</p>
              <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600 dark:text-sky-400">Field Operations</p>
            </div>
          </div>
        </div>

        <div className="px-4 pb-2 pt-5">
          <p className="px-2 text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            Observer Workspace
          </p>
        </div>

        <nav aria-label="Observer workspace" className="flex-1 space-y-1 overflow-y-auto px-3">
          {renderNavItems()}
        </nav>

        <div className="space-y-3 border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-800/80 dark:bg-slate-950/30">
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 dark:border-emerald-500/20 dark:bg-emerald-950/20">
            <ShieldCheck size={16} className="shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-bold leading-tight text-emerald-700 dark:text-emerald-200">Encrypted Session</p>
              <p className="truncate text-[11px] text-emerald-600/80 dark:text-emerald-400/80">Offline queue protected</p>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold text-white">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold leading-tight text-slate-900 dark:text-white">{user?.name ?? 'Observer'}</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.state_name ?? 'Field Observer'}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
            >
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main Content Column ──────────────────────────────────────────── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#081322]/90">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              {backTo && (
                <button
                  type="button"
                  onClick={() => navigate(backTo)}
                  aria-label="Go back"
                  className={iconButton}
                >
                  <ArrowLeft size={18} aria-hidden="true" />
                </button>
              )}
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-700 text-base font-black text-white lg:hidden">
                E
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase leading-none tracking-widest text-blue-600 dark:text-sky-400">
                  {subtitle}
                </p>
                <h1 className="mt-1 truncate text-base font-bold leading-none text-slate-900 sm:text-lg dark:text-white">
                  {title}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {pendingCount > 0 && (
                <span className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700 sm:inline-flex dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  {isSyncing ? 'Syncing…' : `${pendingCount} Queued`}
                </span>
              )}

              <span
                role="status"
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${
                  isOnline
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300'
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
                  className={iconButton}
                >
                  <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                className={`${iconButton} hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 lg:hidden dark:hover:border-rose-500/30 dark:hover:bg-rose-500/15 dark:hover:text-rose-400`}
              >
                <LogOut size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* ── Mobile Bottom Navigation ─────────────────────────────────────── */}
      <nav
        aria-label="Mobile observer navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-xl lg:hidden dark:border-slate-800 dark:bg-[#081322]/95"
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
                  active
                    ? 'text-blue-600 dark:text-sky-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <span className="relative">
                  <Icon size={19} aria-hidden="true" />
                  {item.id === 'notifications' && unreadCount > 0 && (
                    <span
                      className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white dark:bg-sky-500"
                      aria-label={`${unreadCount} unread`}
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </span>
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
              moreIsActive || moreOpen
                ? 'text-blue-600 dark:text-sky-400'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Ellipsis size={19} aria-hidden="true" />
            <span>More</span>
          </button>
          {moreOpen && (
            <div
              role="menu"
              aria-label="More observer navigation options"
              className="absolute bottom-full right-2 mb-2 min-w-48 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-[#09182a]"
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
                      active
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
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
