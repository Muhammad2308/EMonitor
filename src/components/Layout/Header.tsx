import React from 'react';
import { ThemeToggle } from '../UI/ThemeToggle';
import { useAuthStore } from '../../store/useAuthStore';
import { GlobalElectionFilter } from './GlobalElectionFilter';
import { HeaderElectionsBell } from './HeaderElectionsBell';
import { HeaderInboxBell } from './HeaderInboxBell';
import { HeaderPlatformBell } from './HeaderPlatformBell';
import { Shield, RefreshCw } from 'lucide-react';

const Header: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const isSuperAdmin = user?.role === 'cybernet_superadmin' || user?.role_type === 'cybernet_superadmin';

  if (isSuperAdmin) {
    return (
      <header className="hidden border-b border-slate-800/60 bg-slate-950/60 backdrop-blur-2xl lg:block relative z-30 px-8 py-4">
        <div className="flex items-center justify-between gap-6">
          {/* Left: Platform Sovereign Title */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)] animate-pulse" />
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-400">
                PLATFORM SOVEREIGN
              </span>
            </div>
            <span className="text-slate-600">|</span>
            <span className="text-xs font-mono text-slate-400">
              CYBERNET SYSTEM ARCHITECTURE · EM-2026-LX
            </span>
          </div>

          {/* Center/Right: Scope Dropdown & Telemetry Status Pills */}
          <div className="flex items-center gap-3">
            <GlobalElectionFilter />

            {/* Sync Pill */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] font-mono text-slate-400">
              <RefreshCw size={12} className="text-indigo-400" />
              <span>Synced 2m ago</span>
            </div>

            {/* Tenants Health Pill */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] font-mono text-slate-300">
              <span className="text-emerald-400 font-bold">8 Tenants</span>
              <span>Operational</span>
              <span className="text-slate-600">·</span>
              <span className="text-indigo-400 font-semibold">100% Uptime</span>
            </div>

            {/* Admin Privilege Tag */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-950/40 border border-purple-500/30 text-[11px] font-mono text-purple-300">
              <Shield size={12} className="text-purple-400" />
              <span className="font-bold">CS · Cybernet Admin</span>
              <span className="rounded bg-purple-500/20 px-1 py-0.2 text-[9px] text-purple-200 uppercase tracking-wider">
                ROOT
              </span>
            </div>

            <ThemeToggle />
            <HeaderPlatformBell />
          </div>
        </div>
      </header>
    );
  }

  const role = user?.role ?? user?.role_type;
  const roleLabel = role === 'state_master_admin'
    ? 'State master administrator'
    : role === 'state_admin'
      ? 'State administrator'
      : 'Administrator';

  return (
    <header className="relative z-[105] hidden h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-8 dark:border-slate-800 dark:bg-slate-950 lg:flex">
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">State operations</p>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          {user?.state_name ? `${user.state_name} · ${roleLabel}` : roleLabel}
        </p>
      </div>
      <div className="flex items-center gap-3">
        {user?.state_name && (
          <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {user.state_name}
          </span>
        )}
        <ThemeToggle compact />
        <HeaderElectionsBell />
        <HeaderInboxBell />
      </div>
    </header>
  );
};

export default Header;
