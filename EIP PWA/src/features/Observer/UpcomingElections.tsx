import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { observerAPI, type UpcomingElection } from './api';

const daysUntil = (iso: string) => {
  const ms = new Date(iso.replace(' ', 'T')).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
};

const typeLabel: Record<string, string> = {
  presidential: 'Presidential',
  governorship: 'Governorship',
  senate: 'Senate',
  house_of_reps: 'House of Reps',
  state_assembly: 'State Assembly',
  chairmanship: 'LGA Chairmanship',
  councillor: 'Councillorship',
};

export const NextElectionCard: React.FC<{ election: UpcomingElection }> = ({ election }) => {
  const navigate = useNavigate();
  const days = daysUntil(election.starts_at);
  const date = new Date(election.starts_at.replace(' ', 'T'));
  const dateLabel = date
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .toUpperCase();
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'long' });
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const type = typeLabel[election.election_type] ?? election.election_type;
  const scope = election.state_name ? `${type} · ${election.state_name}` : `${type} · National`;

  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-lg shadow-blue-600/20">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-widest text-blue-100">Next election</p>
        <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-extrabold text-blue-700">
          {days} {days === 1 ? 'day' : 'days'} to go
        </span>
      </div>

      <p className="mt-3 text-3xl font-black leading-none tracking-tight">{dateLabel}</p>
      <p className="mt-1.5 text-sm font-medium text-blue-100">
        {weekday} · {time} WAT
      </p>

      <div className="mt-5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-bold">{election.title}</p>
          <p className="mt-0.5 text-sm text-blue-100">{scope}</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/observer/elections')}
          className="shrink-0 rounded-lg px-1 py-1 text-sm font-bold text-white underline decoration-blue-200/70 underline-offset-4 transition-colors hover:text-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Switch
        </button>
      </div>
    </section>
  );
};

const statusPill = (status: UpcomingElection['status']) => {
  if (status === 'active') {
    return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300';
  }
  if (status === 'postponed') {
    return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300';
  }
  return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300';
};

const statusLabel = (status: UpcomingElection['status']) =>
  status === 'active' ? 'Active' : status === 'postponed' ? 'Postponed' : 'Upcoming';

export const UpcomingElections: React.FC = () => {
  const query = useQuery({
    queryKey: ['observer', 'elections'],
    queryFn: () => observerAPI.upcomingElections(),
    staleTime: 5 * 60_000,
  });

  const elections = query.data?.data ?? [];

  return (
    <section
      aria-labelledby="upcoming-heading"
      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div>
        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Calendar</p>
        <h2 id="upcoming-heading" className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
          Upcoming elections
        </h2>
      </div>

      {query.isLoading && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Loading elections…</p>}

      {!query.isLoading && elections.length === 0 && (
        <p className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          No upcoming elections are scheduled for your state yet.
        </p>
      )}

      <ol className="mt-3 space-y-2">
        {elections.map((election) => {
          const date = new Date(election.starts_at.replace(' ', 'T'));
          return (
            <li
              key={election.id}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-500/15">
                <span className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-300">
                  {date.toLocaleString('en', { month: 'short' })}
                </span>
                <span className="text-sm font-black leading-none text-blue-700 dark:text-blue-200">
                  {String(date.getDate()).padStart(2, '0')}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{election.title}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {typeLabel[election.election_type] ?? election.election_type}
                  {election.state_name ? ` · ${election.state_name}` : ' · National'}
                </p>
              </div>

              <span
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusPill(election.status)}`}
              >
                {statusLabel(election.status)}
              </span>
              <ChevronRight size={16} className="shrink-0 text-slate-400 dark:text-slate-600" aria-hidden="true" />
            </li>
          );
        })}
      </ol>
    </section>
  );
};
