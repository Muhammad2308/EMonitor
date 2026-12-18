import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LogOut, Radio } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { geographyAPI } from '../../features/PollingUnits/api';
import { stateAdminNavItems, superAdminNavItems } from './navItems';

const badgeColors: Record<string, string> = {
  default: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/20',
  success: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/20',
  purple: 'bg-purple-500/20 text-purple-400 border-purple-500/30 font-mono',
  danger: 'bg-rose-500/20 text-rose-400 border-rose-500/30 font-mono shadow-[0_0_10px_rgba(244,63,94,0.3)]',
};

const Sidebar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const isSuperAdmin = user?.role === 'cybernet_superadmin' || user?.role_type === 'cybernet_superadmin';
  const navList = isSuperAdmin ? superAdminNavItems : stateAdminNavItems;
  const reviewScopeKey = [user?.id, user?.role_type ?? user?.role, user?.state_id];

  // Pending observer evidence awaiting verification — drives the Polling Units badge.
  const statsQuery = useQuery({
    queryKey: ['geography', 'pu-stats', ...reviewScopeKey],
    queryFn: () => geographyAPI.stats(),
    refetchInterval: 60_000,
    enabled: !isSuperAdmin && user !== null,
  });
  const pendingReviews = statsQuery.data?.pending_submissions ?? 0;

  const initials = (user?.name || '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <aside
      className={`relative z-20 hidden shrink-0 flex-col overflow-hidden border-r lg:flex ${
        isSuperAdmin
          ? 'border-slate-800/60 bg-slate-950/70 shadow-2xl backdrop-blur-2xl'
          : 'state-admin-sidebar border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950'
      }`}
      style={{ width: isSuperAdmin ? '310px' : '256px' }}
    >
      {/* Logo & Platform Scope Section */}
      <div className={`border-b p-5 ${isSuperAdmin ? 'border-slate-800/60' : 'border-slate-200 dark:border-slate-800'}`}>
        <div className="flex items-center gap-3.5">
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg text-xl font-bold text-white ${
            isSuperAdmin ? 'bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-500/30' : 'bg-blue-700'
          }`}>
            E
          </div>
          <div className="min-w-0 flex-1">
            <h1 className={`text-lg font-bold leading-none tracking-tight ${isSuperAdmin ? 'text-white' : 'text-slate-950 dark:text-white'}`}>ElectWatch</h1>
            <p className={`mt-1 text-[11px] font-medium ${isSuperAdmin ? 'uppercase tracking-wider text-indigo-400' : 'text-slate-600 dark:text-slate-400'}`}>
              {isSuperAdmin ? 'SOVEREIGN PLATFORM' : 'State operations'}
            </p>
          </div>
        </div>

        {!isSuperAdmin && user?.state_name && (
          <p className="mt-4 truncate rounded-md bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {user.state_name}
          </p>
        )}

        {isSuperAdmin && (
          <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-400 tracking-wider">COMMAND SCOPE:</span>
            <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-indigo-300 font-semibold border border-indigo-500/30">
              FED-DIS-01
            </span>
          </div>
        )}
      </div>

      {/* Navigation Menu */}
      <nav aria-label="Primary" className="custom-scrollbar flex-1 overflow-y-auto p-3">
        {navList.map((item) => {
          const active = location.pathname === item.href || (item.href !== '/admin/dashboard' && location.pathname.startsWith(item.href));
          const Icon = item.icon;
          const badgeClass = item.badgeVariant ? (badgeColors[item.badgeVariant] || badgeColors.default) : badgeColors.default;
          const showPendingBadge = item.id === 'polling-units' && pendingReviews > 0;

          return (
            <Link
              key={item.id}
              to={item.href}
              aria-current={active ? 'page' : undefined}
              className={`group mb-1 flex min-h-11 cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 transition-colors ${
                isSuperAdmin
                  ? active
                    ? 'border-indigo-500/40 bg-indigo-600/20 text-white'
                    : 'border-transparent text-slate-400 hover:border-slate-800 hover:bg-slate-900/60 hover:text-slate-200'
                  : active
                    ? 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-100'
                    : 'border-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Icon
                  size={18}
                  className={`shrink-0 transition-colors ${
                    isSuperAdmin
                      ? active ? 'text-indigo-400' : 'text-slate-500 group-hover:text-slate-300'
                      : active ? 'text-blue-700 dark:text-blue-300' : 'text-slate-500 dark:text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium leading-tight">{item.label}</p>
                  {item.subtitle && (
                    <p className="text-[11px] text-slate-500 group-hover:text-slate-400 truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  )}
                </div>
              </div>

              {showPendingBadge ? (
                <span
                  className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 px-2 text-[11px] font-black text-slate-950 shadow-sm"
                  aria-label={`${pendingReviews} polling units awaiting verification`}
                >
                  {pendingReviews > 99 ? '99+' : pendingReviews}
                </span>
              ) : item.badge ? (
                <span className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${badgeClass}`}>
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Node Telemetry Card (SuperAdmin only) */}
      {isSuperAdmin && (
        <div className="mx-4 mb-3 rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 text-[11px] font-mono text-slate-400 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Radio size={12} className="text-emerald-400 animate-pulse" />
              Production Master
            </span>
            <span className="text-indigo-400 font-bold">NODE-01</span>
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500">
            <span>EAGLE SIGNATRO</span>
            <span>v2.4-enterprise</span>
          </div>
        </div>
      )}

      {/* User Profile Section */}
      <div className={`border-t p-4 ${
        isSuperAdmin ? 'border-slate-800/60 bg-slate-900/40' : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white ${
            isSuperAdmin ? 'bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg' : 'bg-slate-700 dark:bg-slate-800'
          }`}>
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className={`truncate text-sm font-semibold leading-tight ${isSuperAdmin ? 'text-white' : 'text-slate-900 dark:text-slate-100'}`}>{user?.name}</p>
            <p className="mt-0.5 truncate text-xs font-medium capitalize text-slate-600 dark:text-slate-400">
              {isSuperAdmin ? 'Super Root Privilege' : (user?.role || user?.role_type)?.replaceAll('_', ' ')}
            </p>
          </div>
          <button
            onClick={() => { logout(); navigate('/login'); }}
            title="Log out"
            aria-label="Log out"
            className="flex shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-400 transition-colors duration-200 hover:bg-red-500/10 hover:text-red-400 w-9 h-9"
          >
            <LogOut size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
