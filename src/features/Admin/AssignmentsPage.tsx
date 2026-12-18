import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, ArrowRight, ChevronDown, ClipboardList, Layers, MapPin, Plus, Search, Table2, UserPlus, Users, X } from 'lucide-react';
import AdminLayout from '../../components/Layout/AdminLayout';
import { Button } from '../../components/UI';
import { formatDateTime, formatNumber } from '../../utils/formatting';
import { geographyAPI } from '../PollingUnits/api';
import {
    observerAssignmentsAPI,
    stateElectionAPI,
    usersAPI,
    type AdminUser,
    type DrilldownLga,
    type ObserverAssignment,
} from './api';
import { useAuthStore } from '../../store/useAuthStore';
import { isObserverRole } from '../../utils/roles';

const pageSize = 20;

const statusLabel = (status: string) => {
    if (status === 'pending_confirmation') return 'Awaiting acceptance';
    if (status === 'accepted') return 'Accepted';
    if (status === 'declined') return 'Declined';
    if (status === 'recalled') return 'Revoked';
    if (status === 'completed') return 'Completed';
    if (status === 'active') return 'Assigned';
    return status.replaceAll('_', ' ');
};

const statusStyle = (status: string) => {
    if (status === 'accepted' || status === 'active') return 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200';
    if (status === 'pending_confirmation') return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200';
    if (status === 'declined' || status === 'recalled') return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200';
    if (status === 'completed') return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200';
    return 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
};

const isCurrentAssignment = (status: string) => status === 'pending_confirmation' || status === 'accepted' || status === 'active';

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
            role: 'observer,party_agent,lga_agent,ward_agent',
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
        queryKey: ['state-admin', 'election-schedules'],
        queryFn: () => stateElectionAPI.schedules(),
    });
    const scheduleOptions = schedules.data?.data ?? [];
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
                queryClient.invalidateQueries({ queryKey: ['admin', 'assignment-drilldown'] }),
                queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
            ]);
            onClose();
        },
        onError: (reason) => setError(getApiError(reason)),
    });

    const units = pollingUnits.data?.data ?? [];
    const selectedObserver = observers.data?.data.find((item) => String(item.id) === observerId);
    const selectedUnit = units.find((item) => String(item.id) === pollingUnitId);
    const existingActiveAssignment = existingAssignments.data?.data.find((assignment) => isCurrentAssignment(assignment.status));
    // No election set for the state (or the lookup failed): block assignment entirely.
    const scheduleBlocked = !schedules.isLoading && (schedules.isError || scheduleOptions.length === 0);

    return (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <section role="dialog" aria-modal="true" aria-labelledby="assignment-dialog-title" className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-2xl sm:p-6">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h2 id="assignment-dialog-title" className="text-xl font-bold text-slate-950 dark:text-white">Assign an observer</h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            Select an active observer, an official polling unit, and a verified state election.
                        </p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close dialog" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                        <X size={19} />
                    </button>
                </div>

                {error && <p role="alert" className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">{error}</p>}

                {scheduleBlocked ? (
                        <div className="mt-5 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-6 text-center dark:border-amber-900 dark:bg-amber-950/40">
                            <AlertCircle size={26} className="mx-auto text-amber-600 dark:text-amber-400" aria-hidden="true" />
                            <h3 className="mt-3 text-base font-semibold text-amber-950 dark:text-amber-100">No election set for your state</h3>
                            <p className="mt-1 text-sm text-amber-800 dark:text-amber-200">
                                {schedules.isError
                                    ? 'We could not load your state elections. Check your connection and try again.'
                                    : 'Observers cannot be assigned until an election is set and verified for your state. Confirm the election from the header notifications first.'}
                            </p>
                            {schedules.isError && (
                                <button type="button" onClick={() => void schedules.refetch()} className="mt-4 min-h-10 rounded-lg border border-amber-400 px-4 text-sm font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:text-amber-100 dark:hover:bg-amber-950/60">Retry</button>
                            )}
                        </div>
                    ) : (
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
                        <label htmlFor="assignment-election-schedule" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200">State election</label>
                        <select id="assignment-election-schedule" required value={scheduleId} onChange={(event) => setScheduleId(event.target.value)} disabled={schedules.isLoading || scheduleOptions.length === 0} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                            <option value="">{schedules.isLoading ? 'Loading elections…' : 'Select an election'}</option>
                            {scheduleOptions.map((schedule) => <option key={schedule.id} value={schedule.id}>{schedule.title} · {schedule.verification_status === 'verified' ? 'Verified' : 'Pending verification'}</option>)}
                        </select>
                        {schedules.isError && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">Could not load state elections.</p>}
                        {!schedules.isLoading && !schedules.isError && scheduleOptions.length === 0 && (
                            <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
                                No election is scheduled for your state yet. Verify an election from the header notifications before assigning observers.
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
                            This observer already has a current assignment to this polling unit for another election.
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
                    )}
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
                queryClient.invalidateQueries({ queryKey: ['admin', 'assignment-drilldown'] }),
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

const AssignUnitDialog: React.FC<{
    pollingUnit: { id: number; name: string; pu_code: string };
    wardName: string;
    scheduleId: number;
    scheduleLabel: string;
    onClose: () => void;
}> = ({ pollingUnit, wardName, scheduleId, scheduleLabel, onClose }) => {
    const queryClient = useQueryClient();
    const [observerSearch, setObserverSearch] = useState('');
    const [observerId, setObserverId] = useState('');
    const [error, setError] = useState<string | null>(null);

    const observers = useQuery({
        queryKey: ['admin', 'assignment-observers', observerSearch],
        queryFn: () => usersAPI.list({
            role: 'observer,party_agent,lga_agent,ward_agent',
            status: 'active',
            search: observerSearch.trim() || undefined,
            limit: 50,
        }),
    });

    const create = useMutation({
        mutationFn: () => observerAssignmentsAPI.create({
            user_id: Number(observerId),
            polling_unit_id: pollingUnit.id,
            election_schedule_id: scheduleId,
        }),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['admin', 'assignments'] }),
                queryClient.invalidateQueries({ queryKey: ['admin', 'assignment-drilldown'] }),
                queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
            ]);
            onClose();
        },
        onError: (reason) => setError(getApiError(reason)),
    });

    return (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <section role="dialog" aria-modal="true" aria-labelledby="assign-unit-title" className="w-full max-w-lg rounded-t-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-2xl sm:p-6">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h2 id="assign-unit-title" className="text-xl font-bold text-slate-950 dark:text-white">Assign observer</h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Assign an active observer to this polling unit.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close dialog" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X size={19} /></button>
                </div>

                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-950">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{pollingUnit.name}</p>
                    <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-400">{pollingUnit.pu_code} · {wardName}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Election: {scheduleLabel}</p>
                </div>

                {error && <p role="alert" className="mt-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">{error}</p>}

                <form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); setError(null); create.mutate(); }}>
                    <div>
                        <label htmlFor="assign-unit-observer-search" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200">Observer</label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <input id="assign-unit-observer-search" type="search" value={observerSearch} onChange={(event) => { setObserverSearch(event.target.value); setObserverId(''); }} placeholder="Search active observers" className="min-h-11 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                            <select required aria-label="Choose observer" value={observerId} onChange={(event) => setObserverId(event.target.value)} disabled={observers.isLoading || observers.isError} className="min-h-11 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                                <option value="">{observers.isLoading ? 'Loading observers…' : 'Select an observer'}</option>
                                {(observers.data?.data ?? []).map((observer: AdminUser) => <option key={observer.id} value={observer.id}>{observer.name} · {observer.email}</option>)}
                            </select>
                        </div>
                        {observers.isError && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">Observer list unavailable.</p>}
                        {observers.isSuccess && observers.data.data.length === 0 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">No active observers match this search.</p>}
                    </div>
                    <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row sm:justify-end">
                        <Button type="button" variant="ghost" onClick={onClose} disabled={create.isPending}>Cancel</Button>
                        <Button type="submit" variant="primary" disabled={!observerId || create.isPending || observers.isError} isLoading={create.isPending} className="min-h-11">Assign observer</Button>
                    </div>
                </form>
            </section>
        </div>
    );
};

const AssignObserverDialog: React.FC<{ observer: AdminUser; onClose: () => void }> = ({ observer, onClose }) => {
    const queryClient = useQueryClient();
    const [unitSearch, setUnitSearch] = useState('');
    const [unitLgaId, setUnitLgaId] = useState('');
    const [pollingUnitId, setPollingUnitId] = useState('');
    const [scheduleId, setScheduleId] = useState('');
    const [error, setError] = useState<string | null>(null);

    const schedules = useQuery({
        queryKey: ['state-admin', 'election-schedules'],
        queryFn: () => stateElectionAPI.schedules(),
    });
    const scheduleOptions = schedules.data?.data ?? [];
    const selectedSchedule = scheduleOptions.find((schedule) => String(schedule.id) === scheduleId);

    const lgaOptions = useQuery({
        queryKey: ['state-admin', 'assignment-lgas'],
        queryFn: () => geographyAPI.lgas({ for_observer_assignment: true }),
    });

    const canQueryUnits = unitSearch.trim().length >= 2 || Boolean(unitLgaId);
    const pollingUnits = useQuery({
        queryKey: ['admin', 'assignment-polling-units', 'state', unitLgaId || 'all', unitSearch],
        queryFn: () => geographyAPI.pollingUnits({
            all: true,
            search: unitSearch.trim() || undefined,
            lga_id: unitLgaId ? Number(unitLgaId) : undefined,
            for_observer_assignment: true,
        }),
        enabled: canQueryUnits,
    });

    const create = useMutation({
        mutationFn: () => observerAssignmentsAPI.create({
            user_id: observer.id,
            polling_unit_id: Number(pollingUnitId),
            election_schedule_id: Number(scheduleId),
        }),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['admin', 'assignments'] }),
                queryClient.invalidateQueries({ queryKey: ['admin', 'assignment-drilldown'] }),
                queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
            ]);
            onClose();
        },
        onError: (reason) => setError(getApiError(reason)),
    });

    const units = pollingUnits.data?.data ?? [];
    const selectedUnit = units.find((unit) => String(unit.id) === pollingUnitId);
    // No election set for the state (or the lookup failed): block assignment entirely.
    const scheduleBlocked = !schedules.isLoading && (schedules.isError || scheduleOptions.length === 0);

    return (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <section role="dialog" aria-modal="true" aria-labelledby="assign-observer-title" className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-2xl sm:p-6">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h2 id="assign-observer-title" className="text-xl font-bold text-slate-950 dark:text-white">Assign observer to an election</h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Choose a state election and the polling unit this observer will cover.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close dialog" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X size={19} /></button>
                </div>

                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-950">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{observer.name}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{observer.email}{observer.lga_name ? ` · ${observer.lga_name} LGA` : ''}</p>
                </div>

                {error && <p role="alert" className="mt-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">{error}</p>}

                {scheduleBlocked ? (
                    <div className="mt-5 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-6 text-center dark:border-amber-900 dark:bg-amber-950/40">
                        <AlertCircle size={26} className="mx-auto text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <h3 className="mt-3 text-base font-semibold text-amber-950 dark:text-amber-100">No election set for your state</h3>
                        <p className="mt-1 text-sm text-amber-800 dark:text-amber-200">
                            {schedules.isError
                                ? 'We could not load your state elections. Check your connection and try again.'
                                : 'Observers cannot be assigned until an election is set and verified for your state. Confirm the election from the header notifications first.'}
                        </p>
                        {schedules.isError && (
                            <button type="button" onClick={() => void schedules.refetch()} className="mt-4 min-h-10 rounded-lg border border-amber-400 px-4 text-sm font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:text-amber-100 dark:hover:bg-amber-950/60">Retry</button>
                        )}
                    </div>
                ) : (
                <form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); setError(null); create.mutate(); }}>
                    <div>
                        <label htmlFor="assign-observer-election" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200">State election</label>
                        <select id="assign-observer-election" required value={scheduleId} onChange={(event) => setScheduleId(event.target.value)} disabled={schedules.isLoading || scheduleOptions.length === 0} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                            <option value="">{schedules.isLoading ? 'Loading elections…' : 'Select an election'}</option>
                            {scheduleOptions.map((schedule) => <option key={schedule.id} value={schedule.id}>{schedule.title} · {schedule.verification_status === 'verified' ? 'Verified' : 'Pending verification'}</option>)}
                        </select>
                        {schedules.isError && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">Could not load state elections.</p>}
                        {!schedules.isLoading && !schedules.isError && scheduleOptions.length === 0 && (
                            <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">No election is scheduled for your state yet. Verify one from the header notifications first.</p>
                        )}
                    </div>

                    <div>
                        <label htmlFor="assign-observer-unit-lga" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200">Local Government Area</label>
                        <select id="assign-observer-unit-lga" value={unitLgaId} onChange={(event) => { setUnitLgaId(event.target.value); setPollingUnitId(''); }} disabled={lgaOptions.isLoading} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                            <option value="">{lgaOptions.isLoading ? 'Loading LGAs…' : 'All LGAs in the state'}</option>
                            {(lgaOptions.data ?? []).map((lga) => <option key={lga.id} value={lga.id}>{lga.name}</option>)}
                        </select>
                        {lgaOptions.isError && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">LGAs could not be loaded. Check your connection and try again.</p>}
                    </div>

                    <div>
                        <label htmlFor="assign-observer-unit-search" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200">Polling unit</label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <input id="assign-observer-unit-search" type="search" value={unitSearch} onChange={(event) => { setUnitSearch(event.target.value); setPollingUnitId(''); }} placeholder="Search by name or code" className="min-h-11 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                            <select required aria-label="Choose polling unit" value={pollingUnitId} onChange={(event) => setPollingUnitId(event.target.value)} disabled={!canQueryUnits || pollingUnits.isLoading || pollingUnits.isError} className="min-h-11 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                                <option value="">{!canQueryUnits ? 'Pick an LGA or type 2+ characters' : pollingUnits.isLoading ? 'Searching polling units…' : 'Select a polling unit'}</option>
                                {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.pu_code} · {unit.name}</option>)}
                            </select>
                        </div>
                        {pollingUnits.isError && <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">Polling units could not be loaded. Check your connection and try again.</p>}
                        {pollingUnits.isSuccess && units.length === 0 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">No polling units match this filter.</p>}
                    </div>

                    {selectedUnit && (
                        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
                            <p className="font-semibold">Assignment summary</p>
                            <p className="mt-1">{observer.name} → {selectedUnit.name} ({selectedUnit.pu_code})</p>
                            <p className="text-xs">{selectedUnit.ward_name ?? 'Ward unavailable'} · {selectedUnit.lga_name ?? 'LGA unavailable'} · {selectedSchedule?.election_name}</p>
                        </div>
                    )}

                    <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row sm:justify-end">
                        <Button type="button" variant="ghost" onClick={onClose} disabled={create.isPending}>Cancel</Button>
                        <Button type="submit" variant="primary" disabled={!pollingUnitId || !scheduleId || create.isPending || schedules.isError || pollingUnits.isError} isLoading={create.isPending} className="min-h-11">Assign observer</Button>
                    </div>
                </form>
                )}
            </section>
        </div>
    );
};

const CoverageExplorer: React.FC = () => {
    const [scheduleId, setScheduleId] = useState('');
    const [lgaId, setLgaId] = useState('');
    const [assignTarget, setAssignTarget] = useState<{ pollingUnit: { id: number; name: string; pu_code: string }; wardName: string } | null>(null);

    const schedules = useQuery({
        queryKey: ['state-admin', 'election-schedules'],
        queryFn: () => stateElectionAPI.schedules(),
        staleTime: 30_000,
    });
    const scheduleRows = schedules.data?.data ?? [];

    useEffect(() => {
        if (!scheduleId && scheduleRows.length > 0) setScheduleId(String(scheduleRows[0].id));
    }, [scheduleRows, scheduleId]);

    const lgasList = useQuery({
        queryKey: ['geography', 'lgas'],
        queryFn: () => geographyAPI.lgas(),
        staleTime: 5 * 60_000,
    });

    const tree = useQuery({
        queryKey: ['admin', 'assignment-drilldown', scheduleId, lgaId],
        queryFn: () => observerAssignmentsAPI.drilldown({
            election_schedule_id: scheduleId ? Number(scheduleId) : undefined,
            lga_id: lgaId ? Number(lgaId) : undefined,
        }),
        enabled: scheduleId !== '',
        refetchInterval: 60_000,
    });

    const lgas: DrilldownLga[] = tree.data?.data ?? [];
    const selectedSchedule = scheduleRows.find((schedule) => String(schedule.id) === scheduleId);

    const totals = useMemo(() => {
        let total = 0;
        let assigned = 0;
        lgas.forEach((lga) => {
            total += lga.total_polling_units;
            assigned += lga.assigned_polling_units;
        });
        return { total, assigned, lgas: lgas.length };
    }, [lgas]);

    return (
        <section aria-label="Polling-unit coverage" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1fr)_14rem_auto]">
                <label>
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Election</span>
                    <select value={scheduleId} onChange={(event) => setScheduleId(event.target.value)} disabled={schedules.isLoading || scheduleRows.length === 0} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                        <option value="">{schedules.isLoading ? 'Loading elections…' : 'Select an election'}</option>
                        {scheduleRows.map((schedule) => <option key={schedule.id} value={schedule.id}>{schedule.title}{schedule.verification_status === 'verified' ? '' : ' (pending verification)'}</option>)}
                    </select>
                </label>
                <label>
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">LGA</span>
                    <select value={lgaId} onChange={(event) => setLgaId(event.target.value)} disabled={lgasList.isLoading} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                        <option value="">All LGAs in scope</option>
                        {(lgasList.data ?? []).map((lga) => <option key={lga.id} value={lga.id}>{lga.name}</option>)}
                    </select>
                </label>
                <div className="flex items-end">
                    <button type="button" onClick={() => void tree.refetch()} disabled={tree.isFetching || !scheduleId} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                        {tree.isFetching ? 'Refreshing…' : 'Refresh'}
                    </button>
                </div>
            </div>

            {scheduleRows.length === 0 && !schedules.isLoading && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
                    <Layers size={28} className="mx-auto text-slate-500" aria-hidden="true" />
                    <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">No election to explore</h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Verify an election from the header notifications first, then assign observers across the state hierarchy.</p>
                </div>
            )}

            {tree.isError && (
                <section role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-5 dark:border-rose-900 dark:bg-rose-950/30">
                    <h2 className="font-semibold text-rose-950 dark:text-rose-100">Coverage could not be loaded</h2>
                    <p className="mt-1 text-sm text-rose-800 dark:text-rose-200">Check your connection or permissions and try again.</p>
                    <button type="button" onClick={() => void tree.refetch()} className="mt-3 min-h-10 rounded-lg border border-rose-300 px-3 text-sm font-semibold text-rose-900 dark:border-rose-800 dark:text-rose-100">Retry</button>
                </section>
            )}

            {tree.isLoading && <div role="status" className="space-y-3"><div className="h-14 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" /><div className="h-14 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" /><span className="sr-only">Loading polling-unit coverage</span></div>}

            {tree.isSuccess && lgas.length > 0 && (
                <>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedSchedule?.title ?? 'Election'}</span>
                        <span className="text-slate-600 dark:text-slate-400">{totals.lgas} LGAs · {formatNumber(totals.total)} polling units · <strong className="text-slate-900 dark:text-slate-100">{formatNumber(totals.assigned)}</strong> assigned</span>
                    </div>

                    <div className="space-y-2">
                        {lgas.map((lga) => (
                            <details key={lga.id} className="group overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                    <span className="flex items-center gap-2">
                                        <ChevronDown size={16} className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
                                        <MapPin size={15} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
                                        <span className="font-semibold text-slate-900 dark:text-slate-100">{lga.name}</span>
                                    </span>
                                    <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{lga.assigned_polling_units}/{lga.total_polling_units} PUs assigned</span>
                                </summary>
                                <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
                                    {lga.wards.map((ward) => (
                                        <details key={ward.id} className="group/ward overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                                            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <span className="flex items-center gap-2">
                                                    <ChevronDown size={14} className="text-slate-400 transition-transform group-open/ward:rotate-180" aria-hidden="true" />
                                                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{ward.name}</span>
                                                </span>
                                                <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{ward.assigned_polling_units}/{ward.total_polling_units}</span>
                                            </summary>
                                            <ul className="divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                                                {ward.polling_units.length === 0 && (
                                                    <li className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">No polling units in this ward.</li>
                                                )}
                                                {ward.polling_units.map((unit) => (
                                                    <li key={unit.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{unit.name}</p>
                                                            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                                                {unit.pu_code} · {unit.is_registered ? 'Registered' : 'Unregistered'}
                                                            </p>
                                                        </div>
                                                        {unit.assigned ? (
                                                            <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusStyle(unit.assigned.status)}`}>
                                                                {unit.assigned.observer_name ?? 'Observer'} · {statusLabel(unit.assigned.status)}
                                                            </span>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => setAssignTarget({ pollingUnit: { id: unit.id, name: unit.name, pu_code: unit.pu_code }, wardName: ward.name })}
                                                                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-blue-300 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-200 dark:hover:bg-blue-950/40"
                                                            >
                                                                <UserPlus size={14} aria-hidden="true" /> Assign
                                                            </button>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        </details>
                                    ))}
                                </div>
                            </details>
                        ))}
                    </div>
                </>
            )}

            {tree.isSuccess && lgas.length === 0 && scheduleId && (
                <p className="rounded-lg border border-slate-200 bg-white p-5 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    No LGAs, wards or polling units are in scope for this selection.
                </p>
            )}

            {assignTarget && scheduleId && (
                <AssignUnitDialog
                    pollingUnit={assignTarget.pollingUnit}
                    wardName={assignTarget.wardName}
                    scheduleId={Number(scheduleId)}
                    scheduleLabel={selectedSchedule?.title ?? 'Selected election'}
                    onClose={() => setAssignTarget(null)}
                />
            )}
        </section>
    );
};

const humanize = (value: string | null | undefined) =>
    value ? value.replaceAll('_', ' ').replace(/\b\w/g, (char) => char.toUpperCase()) : '';

const roleStyle = (role: string | null | undefined) => {
    if (isObserverRole(role)) return 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200';
    if (role === 'state_admin') return 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200';
    if (role === 'state_master_admin' || role === 'national_master_admin') return 'border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-900 dark:bg-purple-950/50 dark:text-purple-200';
    return 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
};

const userStatusStyle = (status: string) => {
    if (status === 'active') return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200';
    if (status === 'suspended') return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200';
    return 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
};

/** Non-observer accounts (admins) are shown dimmed and sorted below observers. */
const isAdministrator = (person: AdminUser) => !isObserverRole(person.role);

/**
 * Shown in the Assignments table tab in place of the empty state: a searchable
 * roster of every account scoped to the administrator's state (all roles,
 * including observers) so they can see who exists before assigning.
 */
const StatePersonnelRoster: React.FC<{
    stateName?: string | null;
    users: AdminUser[];
    isLoading: boolean;
    isError: boolean;
    total?: number;
    onRetry: () => void;
    onAssign: (observer: AdminUser) => void;
}> = ({ stateName, users, isLoading, isError, total, onRetry, onAssign }) => {
    const [term, setTerm] = useState('');
    const filtered = useMemo(() => {
        const query = term.trim().toLocaleLowerCase();
        const matched = query
            ? users.filter((person) => [person.name, person.email, person.role]
                .some((value) => value?.toLocaleLowerCase().includes(query)))
            : users;
        // Observers first (they are the assignable accounts); admins last.
        return [...matched].sort((a, b) => Number(isAdministrator(a)) - Number(isAdministrator(b)));
    }, [users, term]);

    return (
        <section aria-label="People in your state" className="space-y-4">
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                            <Users size={18} aria-hidden="true" />
                        </span>
                        <div>
                            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">No assignments yet</h2>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                                People registered in {stateName ?? 'your state'}. Assign an active observer to a polling unit to get started.
                            </p>
                        </div>
                    </div>
                    <label className="relative block sm:w-72">
                        <span className="sr-only">Search people in your state</span>
                        <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                        <input
                            value={term}
                            onChange={(event) => setTerm(event.target.value)}
                            placeholder="Search by name, email or role"
                            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                    </label>
                </div>
            </div>

            {isLoading && (
                <div role="status" className="space-y-3">
                    <div className="h-14 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
                    <div className="h-14 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
                    <span className="sr-only">Loading people in your state</span>
                </div>
            )}

            {isError && (
                <section role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-5 dark:border-rose-900 dark:bg-rose-950/30">
                    <h2 className="font-semibold text-rose-950 dark:text-rose-100">People could not be loaded</h2>
                    <p className="mt-1 text-sm text-rose-800 dark:text-rose-200">Check your connection or permissions and try again.</p>
                    <button type="button" onClick={onRetry} className="mt-3 min-h-10 rounded-lg border border-rose-300 px-3 text-sm font-semibold text-rose-900 dark:border-rose-800 dark:text-rose-100">Retry</button>
                </section>
            )}

            {!isLoading && !isError && users.length === 0 && (
                <p className="rounded-lg border border-slate-200 bg-white p-5 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    No users or observers are registered in your state yet.
                </p>
            )}

            {!isLoading && !isError && users.length > 0 && filtered.length === 0 && (
                <p className="rounded-lg border border-slate-200 bg-white p-5 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    No one matches this search.
                </p>
            )}

            {filtered.length > 0 && (
                <>
                    <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:block">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[860px] text-left">
                                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                                    <tr>{['Name', 'Email', 'Role', 'Status', 'Action'].map((heading) => <th key={heading} scope="col" className="px-4 py-3">{heading}</th>)}</tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {filtered.map((person) => (
                                        <tr key={person.id} className={isAdministrator(person) ? 'opacity-60' : undefined}>
                                            <td className="px-4 py-4 font-semibold text-slate-950 dark:text-white">{person.name}</td>
                                            <td className="px-4 py-4 text-sm text-slate-700 dark:text-slate-300">{person.email}</td>
                                            <td className="px-4 py-4"><span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${roleStyle(person.role)}`}>{humanize(person.role) || 'Member'}</span></td>
                                            <td className="px-4 py-4"><span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${userStatusStyle(person.status)}`}>{humanize(person.status)}</span></td>
                                            <td className="px-4 py-4">
                                                {isObserverRole(person.role) && person.status === 'active' ? (
                                                    <button type="button" onClick={() => onAssign(person)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-300 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-200 dark:hover:bg-blue-950/40">
                                                        <UserPlus size={14} aria-hidden="true" /> Assign
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-slate-500 dark:text-slate-500">—</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <ul className="space-y-3 md:hidden">
                        {filtered.map((person) => (
                            <li key={person.id} className={`rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${isAdministrator(person) ? 'opacity-60' : ''}`}>
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0"><p className="truncate font-semibold text-slate-950 dark:text-white">{person.name}</p><p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">{person.email}</p></div>
                                    <span className={`shrink-0 rounded-full border px-2 py-1 text-xs font-semibold ${userStatusStyle(person.status)}`}>{humanize(person.status)}</span>
                                </div>
                                <p className="mt-2"><span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${roleStyle(person.role)}`}>{humanize(person.role) || 'Member'}</span></p>
                                {isObserverRole(person.role) && person.status === 'active' && (
                                    <button type="button" onClick={() => onAssign(person)} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-blue-300 text-sm font-semibold text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-200 dark:hover:bg-blue-950/40">
                                        <UserPlus size={16} aria-hidden="true" /> Assign to election
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>

                    <p className="text-xs text-slate-600 dark:text-slate-400">
                        {total !== undefined ? `Showing ${filtered.length} of ${total} people in your state` : `${filtered.length} people in your state`}
                    </p>
                </>
            )}
        </section>
    );
};

export const AssignmentsPage: React.FC = () => {
    const user = useAuthStore((state) => state.user);
    const [view, setView] = useState<'table' | 'explorer'>('table');
    const [page, setPage] = useState(1);
    const [electionDate, setElectionDate] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [assignmentDialogOpen, setAssignmentDialogOpen] = useState(false);
    const [revoking, setRevoking] = useState<ObserverAssignment | null>(null);
    const [rosterTarget, setRosterTarget] = useState<AdminUser | null>(null);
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
    const stateUsers = useQuery({
        queryKey: ['admin', 'assignment-state-users'],
        queryFn: () => usersAPI.list({ limit: 100 }),
        enabled: assignments.isSuccess && rows.length === 0 && !electionDate,
        staleTime: 60_000,
    });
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
                        <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">Assign active observers to official polling units and review coverage across every LGA, ward and polling unit in your state.</p>
                    </div>
                    <button type="button" onClick={() => setAssignmentDialogOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
                        <Plus size={17} aria-hidden="true" /> Assign observer
                    </button>
                </header>

                <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">
                    New assignments are sent to the observer for confirmation. The observer accepts or declines; you can revoke an awaiting or accepted assignment at any time.
                </div>

                <div role="tablist" aria-label="Assignments view" className="inline-flex rounded-lg border border-slate-300 p-1 dark:border-slate-700">
                    {([
                        { id: 'table', label: 'Assignments table', icon: Table2 },
                        { id: 'explorer', label: 'Coverage explorer', icon: Layers },
                    ] as const).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={view === tab.id}
                            onClick={() => setView(tab.id)}
                            className={`inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors ${view === tab.id ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'}`}
                        >
                            <tab.icon size={15} aria-hidden="true" /> {tab.label}
                        </button>
                    ))}
                </div>

                {view === 'explorer' ? (
                    <CoverageExplorer />
                ) : (
                    <>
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
                                    <option value="pending_confirmation">Awaiting acceptance</option>
                                    <option value="accepted">Accepted</option>
                                    <option value="declined">Declined</option>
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
                            electionDate ? (
                                <section className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
                                    <ClipboardList size={28} className="mx-auto text-slate-500" aria-hidden="true" />
                                    <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">No assignments found</h2>
                                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">No assignments match this election date.</p>
                                </section>
                            ) : (
                                <StatePersonnelRoster
                                    stateName={user?.state_name}
                                    users={stateUsers.data?.data ?? []}
                                    isLoading={stateUsers.isLoading}
                                    isError={stateUsers.isError}
                                    total={stateUsers.data?.total ?? stateUsers.data?.meta?.total}
                                    onRetry={() => void stateUsers.refetch()}
                                    onAssign={setRosterTarget}
                                />
                            )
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
                                                    <td className="px-4 py-4">{isCurrentAssignment(assignment.status) ? <button type="button" onClick={() => setRevoking(assignment)} className="min-h-10 rounded-lg border border-rose-300 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-200 dark:hover:bg-rose-950/40">Revoke</button> : <span className="text-xs text-slate-500">History retained</span>}</td>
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
                                        {isCurrentAssignment(assignment.status) && <button type="button" onClick={() => setRevoking(assignment)} className="mt-3 min-h-11 w-full rounded-lg border border-rose-300 px-3 text-sm font-semibold text-rose-800 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-200 dark:hover:bg-rose-950/40">Revoke assignment</button>}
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
                    </>
                )}
            </div>
            {assignmentDialogOpen && <AssignmentDialog onClose={() => setAssignmentDialogOpen(false)} />}
            {revoking && <RevokeDialog assignment={revoking} onClose={() => setRevoking(null)} />}
            {rosterTarget && <AssignObserverDialog observer={rosterTarget} onClose={() => setRosterTarget(null)} />}
        </AdminLayout>
    );
};

export default AssignmentsPage;
