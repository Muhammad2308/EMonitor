import React, { useMemo, useState } from 'react';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ClipboardList, Plus, Search, X } from 'lucide-react';
import AdminLayout from '../../components/Layout/AdminLayout';
import { Button } from '../../components/UI';
import { formatDateTime } from '../../utils/formatting';
import { geographyAPI } from '../PollingUnits/api';
import { observerAssignmentsAPI, usersAPI, type AdminUser, type ObserverAssignment } from './api';
import { useAuthStore } from '../../store/useAuthStore';
import api from '../../api';

const pageSize = 20;

const statusLabel = (status: string) => {
  if (status === 'active') return 'Assigned';
  if (status === 'recalled') return 'Revoked';
  if (status === 'completed') return 'Completed';
  return status.replaceAll('_', ' ');
};

const statusStyle = (status: string) => {
  if (status === 'active') return 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200';
  if (status === 'recalled') return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200';
  if (status === 'completed') return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200';
  return 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
};

const getApiError = (error: unknown) => {
  if (axios.isAxiosError<{ errors?: Record<string, string[]>; message?: string }>(error)) {
    const errors = error.response?.data?.errors;
    const first = errors ? Object.values(errors)[0]?.[0] : undefined;
    return first ?? error.response?.data?.message ?? 'The request failed. Please try again.';
  }
  return error instanceof Error ? error.message : 'The request failed. Please try again.';
};

const AssignmentDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const queryClient = useQueryClient();
  const [observerSearch, setObserverSearch] = useState('');
  const [unitSearch, setUnitSearch] = useState('');
  const [observerId, setObserverId] = useState('');
  const [pollingUnitId, setPollingUnitId] = useState('');
  const [scheduleId, setScheduleId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const observers = useQuery({
    queryKey: ['admin', 'assignment-observers', observerSearch],
    queryFn: () => usersAPI.list({
      role: 'observer',
      status: 'active',
      search: observerSearch.trim() || undefined,
      limit: 50,
    }),
  });
  const pollingUnits = useQuery({
    queryKey: ['admin', 'assignment-polling-units', unitSearch],
    queryFn: () => geographyAPI.pollingUnits({
      all: true,
      search: unitSearch.trim() || undefined,
    }),
    enabled: unitSearch.trim().length >= 2,
  });
  const existingAssignments = useQuery({
    queryKey: ['admin', 'assignment-pair', observerId, pollingUnitId],
    queryFn: () => observerAssignmentsAPI.list({
      user_id: Number(observerId),
      polling_unit_id: Number(pollingUnitId),
      limit: 10,
    }),
    enabled: Boolean(observerId && pollingUnitId),
  });
  const schedules = useQuery({
    queryKey: ['admin', 'assignment-schedules'],
    queryFn: async () =>
      (await api.get<{ data: { id: number; title?: string; election_name: string; starts_at: string }[] }>('/elections/upcoming', {
        params: { assignable: 1 },
      })).data ?? [],
  });
  const scheduleOptions = schedules.data ?? [];
  const selectedSchedule = scheduleOptions.find((schedule) => String(schedule.id) === scheduleId);

  const create = useMutation({
    mutationFn: () => observerAssignmentsAPI.create({
      user_id: Number(observerId),
      polling_unit_id: Number(pollingUnitId),
      election_schedule_id: Number(scheduleId),
    }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'assignments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
      onClose();
    },
    onError: (reason) => setError(getApiError(reason)),
  });

  const units = pollingUnits.data?.data ?? [];
  const selectedObserver = observers.data?.data.find((item) => String(item.id) === observerId);
  const selectedUnit = units.find((item) => String(item.id) === pollingUnitId);
  const existingActiveAssignment = existingAssignments.data?.data.find((assignment) => assignment.status === 'active');

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="assignment-dialog-title" className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="assignment-dialog-title" className="text-xl font-bold text-slate-950 dark:text-white">Assign an observer</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Select an active observer, an official polling unit, and a registered election.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            <X size={19} />
          </button>
        </div>

        {error && <p role="alert" className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">{error}</p>}

        <form className="mt-5 space-y-4" onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          create.mutate();
        }}>
          <div>
            <label htmlFor="assignment-observer-search" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200">Observer</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input id="assignment-observer-search" type="search" value={observerSearch} onChange={(event) => { setObserverSearch(event.target.value); setObserverId(''); }} placeholder="Search active observers by name or email" className="min-h-11 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
              <select required aria-label="Choose observer" value={observerId} onChange={(event) => setObserverId(event.target.value)} disabled={observers.isLoading || observers.isError} className="min-h-11 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                <option value="">{observers.isLoading ? 'Loading observers…' : 'Select an observer'}</option>
                {(observers.data?.data ?? []).map((observer: AdminUser) => <option key={observer.id} value={observer.id}>{observer.name} · {observer.email}</option>)}
              </select>
            </div>
            {observers.isError && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">Observer list unavailable. Retry the request before assigning.</p>}
            {observers.isSuccess && observers.data.data.length === 0 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">No active observers match this search in your scope.</p>}
          </div>

          <div>
            <label htmlFor="assignment-unit-search" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200">Polling unit</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input id="assignment-unit-search" type="search" value={unitSearch} onChange={(event) => { setUnitSearch(event.target.value); setPollingUnitId(''); }} placeholder="Search by official polling-unit name or code" className="min-h-11 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
              <select required aria-label="Choose polling unit" value={pollingUnitId} onChange={(event) => setPollingUnitId(event.target.value)} disabled={unitSearch.trim().length < 2 || pollingUnits.isLoading || pollingUnits.isError} className="min-h-11 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                <option value="">{unitSearch.trim().length < 2 ? 'Enter at least 2 characters to search' : pollingUnits.isLoading ? 'Searching polling units…' : 'Select a polling unit'}</option>
                {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.pu_code} · {unit.name} · {unit.lga_name ?? 'LGA unavailable'}</option>)}
              </select>
            </div>
            {pollingUnits.isError && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">Polling units could not be loaded. Check your connection and try again.</p>}
            {pollingUnits.isSuccess && units.length === 0 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">No polling units match this search in your authorized scope.</p>}
          </div>

          <div>
            <label htmlFor="assignment-election-schedule" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200">Registered election</label>
            <select id="assignment-election-schedule" required value={scheduleId} onChange={(event) => setScheduleId(event.target.value)} disabled={schedules.isLoading || scheduleOptions.length === 0} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
              <option value="">{schedules.isLoading ? 'Loading registered elections…' : 'Select a registered election'}</option>
              {scheduleOptions.map((schedule) => <option key={schedule.id} value={schedule.id}>{(schedule.title || schedule.election_name)} · {new Date(schedule.starts_at).toLocaleDateString()}</option>)}
            </select>
            {schedules.isError && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">Could not load registered elections.</p>}
            {!schedules.isLoading && !schedules.isError && scheduleOptions.length === 0 && (
              <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
                No active election is set for your state by the Super Admin yet. Observer assignment requires an active state election schedule.
              </p>
            )}
          </div>

          {selectedObserver && selectedUnit && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
              <p className="font-semibold">Assignment summary</p>
              <p className="mt-1">{selectedObserver.name} → {selectedUnit.name} ({selectedUnit.pu_code})</p>
              <p className="text-xs">{selectedUnit.ward_name ?? 'Ward unavailable'} · {selectedUnit.lga_name ?? 'LGA unavailable'} · {selectedSchedule?.election_name}</p>
            </div>
          )}
          {existingActiveAssignment && (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
              This observer already has an active assignment to this polling unit. The current backend updates that record’s election date rather than creating a second assignment.
            </p>
          )}
          {existingAssignments.isError && observerId && pollingUnitId && (
            <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-100">
              Could not check for an existing observer/unit assignment. <button type="button" onClick={() => void existingAssignments.refetch()} className="font-semibold underline">Retry the check</button> before submitting.
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose} disabled={create.isPending}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!observerId || !pollingUnitId || !scheduleId || create.isPending || observers.isError || pollingUnits.isError || schedules.isError || existingAssignments.isLoading || existingAssignments.isError} isLoading={create.isPending} className="min-h-11">
              Assign observer
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
};

const RevokeDialog: React.FC<{ assignment: ObserverAssignment; onClose: () => void }> = ({ assignment, onClose }) => {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const revoke = useMutation({
    mutationFn: () => observerAssignmentsAPI.revoke(assignment.id, reason.trim()),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'assignments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
      onClose();
    },
    onError: (cause) => setError(getApiError(cause)),
  });

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="revoke-dialog-title" className="w-full max-w-lg rounded-t-2xl border border-rose-200 bg-white p-5 shadow-2xl dark:border-rose-900 dark:bg-slate-900 sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="revoke-dialog-title" className="text-xl font-bold text-slate-950 dark:text-white">Revoke assignment</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">This preserves the assignment record and sends a notice to the observer.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X size={19} /></button>
        </div>
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-950">
          <p className="font-semibold text-slate-900 dark:text-slate-100">{assignment.user?.name ?? 'Observer'} · {assignment.polling_unit?.name ?? 'Polling unit unavailable'}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{assignment.polling_unit?.pu_code ?? 'Code unavailable'} · {assignment.polling_unit?.ward?.name ?? 'Ward unavailable'} · {assignment.polling_unit?.ward?.lga?.name ?? 'LGA unavailable'} · {assignment.election_date}</p>
        </div>
        {error && <p role="alert" className="mt-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">{error}</p>}
        <form onSubmit={(event) => { event.preventDefault(); setError(null); revoke.mutate(); }} className="mt-4 space-y-3">
          <label htmlFor="revoke-reason" className="block text-sm font-semibold text-slate-800 dark:text-slate-200">Reason for revocation</label>
          <textarea id="revoke-reason" required minLength={3} maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose} disabled={revoke.isPending}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={reason.trim().length < 3 || revoke.isPending} isLoading={revoke.isPending} className="min-h-11">Confirm revocation</Button>
          </div>
        </form>
      </section>
    </div>
  );
};

export const AssignmentsPage: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const [page, setPage] = useState(1);
  const [electionDate, setElectionDate] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assignmentDialogOpen, setAssignmentDialogOpen] = useState(false);
  const [revoking, setRevoking] = useState<ObserverAssignment | null>(null);
  const assignments = useQuery({
    queryKey: ['admin', 'assignments', page, electionDate],
    queryFn: () => observerAssignmentsAPI.list({
      page,
      limit: pageSize,
      election_date: electionDate || undefined,
    }),
    refetchInterval: 60_000,
  });
  const rows = useMemo(() => assignments.data?.data ?? [], [assignments.data?.data]);
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return rows.filter((assignment) => {
      const matchesStatus = !statusFilter || assignment.status === statusFilter;
      const matchesSearch = !term || [
        assignment.user?.name,
        assignment.user?.email,
        assignment.polling_unit?.name,
        assignment.polling_unit?.pu_code,
        assignment.polling_unit?.ward?.name,
        assignment.polling_unit?.ward?.lga?.name,
      ].some((value) => value?.toLocaleLowerCase().includes(term));
      return matchesStatus && matchesSearch;
    });
  }, [rows, search, statusFilter]);
  const meta = assignments.data?.meta;
  const totalPages = meta?.last_page ?? assignments.data?.last_page ?? 1;
  const currentPage = meta?.current_page ?? assignments.data?.current_page ?? page;

  return (
    <AdminLayout>
      <div className="mx-auto max-w-7xl space-y-6 pb-8">
        <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">{user?.state_name ?? 'Authorized state scope'}</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">Observer assignments</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">Assign an active observer to an official polling unit and review the assignment records in your permitted area.</p>
          </div>
          <button type="button" onClick={() => setAssignmentDialogOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
            <Plus size={17} aria-hidden="true" /> Assign observer
          </button>
        </header>

        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">
          The current assignment workflow activates assignments immediately. Observer acceptance and decline are not recorded by the available backend contract.
        </div>

        <section aria-label="Assignment filters" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_12rem_12rem_auto]">
          <label className="relative block">
            <span className="sr-only">Search assignments on this page</span>
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this page" className="min-h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </label>
          <label>
            <span className="sr-only">Filter by assignment status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              <option value="">All statuses on page</option>
              <option value="active">Assigned</option>
              <option value="recalled">Revoked</option>
              <option value="completed">Completed</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by election date</span>
            <input type="date" value={electionDate} onChange={(event) => { setPage(1); setElectionDate(event.target.value); }} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </label>
          <button type="button" onClick={() => void assignments.refetch()} disabled={assignments.isFetching} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
            {assignments.isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
        </section>

        {assignments.isError && (
          <section role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-5 dark:border-rose-900 dark:bg-rose-950/30">
            <h2 className="font-semibold text-rose-950 dark:text-rose-100">Assignments could not be loaded</h2>
            <p className="mt-1 text-sm text-rose-800 dark:text-rose-200">Check your connection or permissions. This is not an empty assignment list.</p>
            <button type="button" onClick={() => void assignments.refetch()} className="mt-3 min-h-10 rounded-lg border border-rose-300 px-3 text-sm font-semibold text-rose-900 dark:border-rose-800 dark:text-rose-100">Try again</button>
          </section>
        )}

        {assignments.isLoading && <div role="status" className="space-y-3"><div className="h-16 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" /><div className="h-16 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" /><span className="sr-only">Loading assignment records</span></div>}

        {assignments.isSuccess && rows.length === 0 && (
          <section className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
            <ClipboardList size={28} className="mx-auto text-slate-500" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">No assignments found</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{electionDate ? 'No assignments match this election date.' : 'Create an assignment to get started.'}</p>
          </section>
        )}

        {assignments.isSuccess && rows.length > 0 && filtered.length === 0 && (
          <p className="rounded-lg border border-slate-200 bg-white p-5 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">No assignments on this page match the selected search and status filters.</p>
        )}

        {filtered.length > 0 && (
          <>
            <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:block">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                    <tr>{['Observer', 'Polling unit', 'Ward / LGA', 'Election date', 'Status', 'Assigned', 'Action'].map((heading) => <th key={heading} scope="col" className="px-4 py-3">{heading}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filtered.map((assignment) => <tr key={assignment.id}>
                      <td className="px-4 py-4"><p className="font-semibold text-slate-950 dark:text-white">{assignment.user?.name ?? 'Observer unavailable'}</p><p className="text-xs text-slate-600 dark:text-slate-400">{assignment.user?.email ?? ''}</p></td>
                      <td className="px-4 py-4"><p className="font-medium text-slate-900 dark:text-slate-100">{assignment.polling_unit?.name ?? 'Polling unit unavailable'}</p><p className="font-mono text-xs text-slate-600 dark:text-slate-400">{assignment.polling_unit?.pu_code ?? 'Code unavailable'}</p></td>
                      <td className="px-4 py-4 text-sm text-slate-700 dark:text-slate-300">{assignment.polling_unit?.ward?.name ?? 'Ward unavailable'}<br /><span className="text-xs text-slate-500">{assignment.polling_unit?.ward?.lga?.name ?? 'LGA unavailable'}</span></td>
                      <td className="px-4 py-4 text-sm text-slate-700 dark:text-slate-300">{assignment.election_date}</td>
                      <td className="px-4 py-4"><span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusStyle(assignment.status)}`}>{statusLabel(assignment.status)}</span></td>
                      <td className="px-4 py-4 text-xs text-slate-600 dark:text-slate-400">{formatDateTime(assignment.assigned_at)}</td>
                      <td className="px-4 py-4">{assignment.status === 'active' ? <button type="button" onClick={() => setRevoking(assignment)} className="min-h-10 rounded-lg border border-rose-300 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-200 dark:hover:bg-rose-950/40">Revoke</button> : <span className="text-xs text-slate-500">History retained</span>}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="space-y-3 md:hidden">
              {filtered.map((assignment) => <li key={assignment.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="truncate font-semibold text-slate-950 dark:text-white">{assignment.user?.name ?? 'Observer unavailable'}</p><p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">{assignment.user?.email ?? ''}</p></div>
                  <span className={`shrink-0 rounded-full border px-2 py-1 text-xs font-semibold ${statusStyle(assignment.status)}`}>{statusLabel(assignment.status)}</span>
                </div>
                <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <p className="font-medium text-slate-900 dark:text-slate-100">{assignment.polling_unit?.name ?? 'Polling unit unavailable'}</p>
                  <p className="font-mono text-xs text-slate-600 dark:text-slate-400">{assignment.polling_unit?.pu_code ?? 'Code unavailable'}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{assignment.polling_unit?.ward?.name ?? 'Ward unavailable'} · {assignment.polling_unit?.ward?.lga?.name ?? 'LGA unavailable'}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Election: {assignment.election_date} · Assigned: {formatDateTime(assignment.assigned_at)}</p>
                </div>
                {assignment.status === 'active' && <button type="button" onClick={() => setRevoking(assignment)} className="mt-3 min-h-11 w-full rounded-lg border border-rose-300 px-3 text-sm font-semibold text-rose-800 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-200 dark:hover:bg-rose-950/40">Revoke assignment</button>}
              </li>)}
            </ul>

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Page {currentPage}{(meta?.total ?? assignments.data?.total) !== undefined ? ` · ${meta?.total ?? assignments.data?.total} assignment records in scope` : ''}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage <= 1 || assignments.isFetching} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"><ArrowLeft size={15} /> Previous</button>
                <button type="button" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={currentPage >= totalPages || assignments.isFetching} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">Next <ArrowRight size={15} /></button>
              </div>
            </div>
          </>
        )}
      </div>
      {assignmentDialogOpen && <AssignmentDialog onClose={() => setAssignmentDialogOpen(false)} />}
      {revoking && <RevokeDialog assignment={revoking} onClose={() => setRevoking(null)} />}
    </AdminLayout>
  );
};

export default AssignmentsPage;
