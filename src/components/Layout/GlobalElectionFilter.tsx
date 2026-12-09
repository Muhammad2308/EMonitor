import React, { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Check, Loader2 } from 'lucide-react';
import api from '../../api';
import {
  useElectionScopeStore,
  ALL_SCOPE,
  type ElectionScope,
  type ElectionScopeStatus,
} from '../../store/useElectionScopeStore';

type ElectionSchedule = {
  id: number;
  election_id: number;
  state_id: number | null;
  title: string;
  starts_at: string;
  ends_at: string;
  accreditation_starts_at: string | null;
  status: string;
  election_name: string;
  election_type: string;
  scope: 'national' | 'state';
  state_name: string | null;
  created_by_name?: string;
};

type ApiList<T> = { data: T[] };

const STATUS_DOT: Record<ElectionScopeStatus, string> = {
  all: 'bg-indigo-400',
  active: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] animate-pulse',
  scheduled: 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.7)]',
  postponed: 'bg-orange-400 shadow-[0_0_6px_rgba(251,146,60,0.7)]',
  closed: 'bg-slate-500',
  cancelled: 'bg-rose-500',
};

const STATUS_TEXT: Record<ElectionScopeStatus, string> = {
  all: 'text-indigo-400',
  active: 'text-emerald-400',
  scheduled: 'text-amber-400',
  postponed: 'text-orange-400',
  closed: 'text-slate-400',
  cancelled: 'text-rose-400',
};

const STATUS_LABEL: Record<ElectionScopeStatus, string> = {
  all: 'Overview',
  active: 'Active',
  scheduled: 'Scheduled',
  closed: 'Closed',
  postponed: 'Postponed',
  cancelled: 'Cancelled',
};

const KNOWN_STATUSES: ElectionScopeStatus[] = ['active', 'scheduled', 'closed', 'postponed', 'cancelled'];

function normalizeStatus(status: string): ElectionScopeStatus {
  return KNOWN_STATUSES.includes(status as ElectionScopeStatus)
    ? (status as ElectionScopeStatus)
    : 'scheduled';
}

function scheduleToScope(schedule: ElectionSchedule): ElectionScope {
  return {
    id: `schedule-${schedule.id}`,
    label: schedule.title,
    stateId: schedule.state_id,
    stateName: schedule.state_name ?? 'Nationwide',
    status: normalizeStatus(schedule.status),
    electionType: schedule.election_name,
    startsAt: schedule.starts_at,
  };
}

export const GlobalElectionFilter: React.FC = () => {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { currentScope, setScope } = useElectionScopeStore();

  const schedulesQuery = useQuery({
    queryKey: ['super-admin', 'election-schedules'],
    queryFn: () => api.get<ApiList<ElectionSchedule>>('/elections/schedules'),
    staleTime: 60_000,
  });

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const scopes: ElectionScope[] = [
    ALL_SCOPE,
    ...(schedulesQuery.data?.data ?? []).map(scheduleToScope),
  ];

  const getStatusDot = (status: ElectionScopeStatus) => (
    <span className={`w-2 h-2 rounded-full ${STATUS_DOT[status]}`} />
  );

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 hover:border-indigo-500/60 shadow-lg text-xs font-semibold text-white transition-all duration-200 backdrop-blur-md"
      >
        {getStatusDot(currentScope.status)}
        <span className="font-mono text-slate-400 uppercase text-[10px] tracking-wider">SCOPE:</span>
        <span className="truncate max-w-[260px] text-slate-100">{currentScope.label}</span>
        <ChevronDown size={14} className={`text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-slate-950/95 border border-slate-800 shadow-2xl backdrop-blur-2xl z-50 overflow-hidden animate-[fadeIn_0.15s_ease-out]">
          <div className="px-3.5 py-2.5 border-b border-slate-800/80 bg-slate-900/60 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Jurisdiction Scope Switcher</span>
            <span className="text-indigo-400">FED-DIS-01</span>
          </div>

          <div className="p-1.5 flex flex-col gap-1 max-h-80 overflow-y-auto custom-scrollbar">
            {schedulesQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 px-3 py-6 text-[11px] text-slate-400">
                <Loader2 size={14} className="animate-spin" />
                <span>Loading registered elections…</span>
              </div>
            ) : schedulesQuery.isError ? (
              <div className="px-3 py-6 text-center text-[11px] text-rose-400">
                Could not load registered elections.
              </div>
            ) : (
              scopes.map((scope) => {
                const isSelected = scope.id === currentScope.id;
                return (
                  <button
                    key={scope.id}
                    onClick={() => {
                      setScope(scope);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl transition-all flex items-start justify-between gap-2.5 ${
                      isSelected
                        ? 'bg-indigo-600/20 border border-indigo-500/40 text-white'
                        : 'hover:bg-slate-900 text-slate-300 hover:text-white border border-transparent'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-1 shrink-0">{getStatusDot(scope.status)}</div>
                      <div className="min-w-0">
                        <p className="font-medium text-xs leading-tight truncate">{scope.label}</p>
                        <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400 font-mono">
                          <span className="truncate">{scope.electionType || 'Official Contest'}</span>
                          <span>·</span>
                          <span className={`shrink-0 ${STATUS_TEXT[scope.status]}`}>{STATUS_LABEL[scope.status]}</span>
                          <span>·</span>
                          <span className="truncate">{scope.stateName}</span>
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check size={14} className="text-indigo-400 shrink-0 mt-1" />}
                  </button>
                );
              })
            )}
          </div>

          <div className="px-3 py-2 border-t border-slate-800/80 bg-slate-900/40 text-[10px] text-slate-400 flex items-center justify-between font-mono">
            <span>Registered Elections:</span>
            <span className="text-emerald-400">
              {schedulesQuery.isSuccess ? `${schedulesQuery.data?.data.length ?? 0} schedules synced` : 'Syncing…'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
