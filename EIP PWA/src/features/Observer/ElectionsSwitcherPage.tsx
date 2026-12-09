import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, Check, Clock3, MapPin, RefreshCw } from 'lucide-react';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { useMyAssignment } from '../Assignments/useMyAssignment';
import { observerAPI } from './api';
import type { ObserverAssignment } from '../../storage/db';
import { useAuthStore } from '../../store/useAuthStore';

function assignmentElectionName(assignment: ObserverAssignment): string {
  return assignment.election_schedule?.election?.name ?? 'Assigned election';
}

function dateLabel(value?: string | null): string {
  if (!value) return 'Date to be confirmed';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date to be confirmed'
    : date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function statusStyle(status?: string): string {
  if (status === 'accepted') return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200';
  return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200';
}

export const ElectionsSwitcherPage: React.FC = () => {
  const navigate = useNavigate();
  const userId = useAuthStore((state) => state.user?.id);
  const { assignments, assignment: selected, selectAssignment, isLoading, isOfflineCopy, error, refresh } = useMyAssignment();
  const [selectionError, setSelectionError] = useState('');
  const elections = useQuery({
    queryKey: ['observer', 'elections', userId],
    queryFn: observerAPI.upcomingElections,
    staleTime: 5 * 60_000,
    enabled: userId !== undefined,
  });

  const openAssignment = (item: ObserverAssignment) => {
    if (!selectAssignment(item.id)) {
      setSelectionError('This assignment is no longer available. Refresh your assignments and try again.');
      return;
    }
    navigate(`/assignment?assignment=${item.id}`);
  };

  return (
    <ObserverLayout title="Elections & assignments" subtitle="YOUR FIELD SCHEDULE" onRefresh={() => void refresh()}>
      <div className="space-y-6">
        <section>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Choose your work context</p>
              <h2 className="mt-1 text-2xl font-black tracking-tight">Your assignments</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                Select an assignment before verifying a location, checking in, or reporting an incident.
              </p>
            </div>
            {isOfflineCopy && <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">Saved offline copy</span>}
          </div>

          {selectionError && <p role="alert" className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">{selectionError}</p>}
          {error && assignments.length === 0 && (
            <div role="alert" className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
              <p>Assignments could not be loaded: {error instanceof Error ? error.message : 'Please try again.'}</p>
              <button type="button" onClick={() => void refresh()} className="mt-2 inline-flex items-center gap-2 font-bold underline"><RefreshCw size={14} /> Retry</button>
            </div>
          )}

          {isLoading && <div className="mt-4 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">Loading your assignments…</div>}
          {!isLoading && assignments.length === 0 && !error && (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
              <h3 className="font-bold">No active assignment yet</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Your State Admin will assign an election and polling unit to your account. You will receive a message here when it is ready.</p>
              <button type="button" onClick={() => navigate('/observer/notifications')} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-4 font-bold dark:border-slate-700">
                Open inbox <ArrowRight size={16} />
              </button>
            </div>
          )}

          <div className="mt-4 grid gap-3">
            {assignments.map((item) => {
              const isSelected = selected?.id === item.id;
              const unit = item.polling_unit;
              const area = [unit.ward?.name, unit.ward?.lga?.name, unit.ward?.lga?.state?.name].filter(Boolean).join(' · ');
              return (
                <article key={item.id} className={`rounded-2xl border bg-white p-4 dark:bg-slate-900 sm:p-5 ${isSelected ? 'border-blue-600 ring-2 ring-blue-600/15 dark:border-blue-400' : 'border-slate-200 dark:border-slate-800'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">{assignmentElectionName(item)}</p>
                      <h3 className="mt-1 text-lg font-black">{unit.name}</h3>
                      <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">{unit.pu_code}</p>
                    </div>
                    <span className={`rounded-full border px-3 py-1 text-xs font-bold ${statusStyle(item.status)}`}>
                      {item.status === 'accepted' ? 'Accepted' : 'Awaiting your response'}
                    </span>
                  </div>
                  <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                    <div className="flex items-start gap-2 text-slate-700 dark:text-slate-300"><CalendarDays size={16} className="mt-0.5 shrink-0 text-slate-400" />{dateLabel(item.election_schedule?.starts_at ?? item.election_date)}</div>
                    <div className="flex items-start gap-2 text-slate-700 dark:text-slate-300"><MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />{area || 'Area details unavailable'}</div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <p className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {isSelected ? <Check size={15} className="text-emerald-600" /> : <Clock3 size={15} />}
                      {isSelected ? 'Current field context' : 'Switching updates your field context'}
                    </p>
                    <button type="button" onClick={() => openAssignment(item)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800">
                      {isSelected ? 'Open assignment' : 'Use this assignment'} <ArrowRight size={16} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Schedule</p>
              <h2 className="mt-1 text-lg font-black">Upcoming elections</h2>
            </div>
            <span className="text-xs font-semibold text-slate-500">{elections.data?.data.length ?? 0} available</span>
          </div>
          {elections.isLoading && <p className="mt-4 text-sm text-slate-500">Loading authorized election schedule…</p>}
          {elections.isError && <p role="alert" className="mt-4 text-sm text-rose-700 dark:text-rose-300">Election schedule unavailable. Retry when you have a connection.</p>}
          {!elections.isLoading && elections.data?.data.length === 0 && <p className="mt-4 text-sm text-slate-500">No upcoming elections are available for your account.</p>}
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {elections.data?.data.map((election) => (
              <li key={election.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-bold">{election.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{dateLabel(election.starts_at)} · {election.state_name ?? 'National'}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${election.status === 'active' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                  {election.status}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </ObserverLayout>
  );
};
