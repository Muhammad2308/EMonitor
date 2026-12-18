import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { Building2, Check, CheckCircle2, Loader2, MapPin, Minus, ShieldCheck, X } from 'lucide-react';
import { stateElectionAPI, type StateElectionScope } from '../../features/Admin/api';
import { formatDate, formatNumber } from '../../utils/formatting';

const getApiError = (error: unknown) => {
    if (axios.isAxiosError<{ errors?: Record<string, string[]>; message?: string }>(error)) {
        const errors = error.response?.data?.errors;
        const first = errors ? Object.values(errors)[0]?.[0] : undefined;
        return first ?? error.response?.data?.message ?? 'The request failed. Please try again.';
    }
    return error instanceof Error ? error.message : 'The request failed. Please try again.';
};

interface Props {
    scheduleId: number;
    onClose: () => void;
}

/**
 * Configure and verify a state election schedule.
 *
 * The state administrator confirms the election the Super Admin published for
 * their state and narrows the polling-unit scope (LGAs / wards) that observers
 * may be assigned to.
 */
export const VerifyElectionModal: React.FC<Props> = ({ scheduleId, onClose }) => {
    const queryClient = useQueryClient();
    const closeRef = useRef<HTMLButtonElement>(null);
    const [selectedWards, setSelectedWards] = useState<Set<number>>(new Set());
    const [selectedConstituencies, setSelectedConstituencies] = useState<Set<number>>(new Set());
    const [initialized, setInitialized] = useState(false);
    const [note, setNote] = useState('');
    const [error, setError] = useState<string | null>(null);

    const scopeQuery = useQuery({
        queryKey: ['state-admin', 'election-scope', scheduleId],
        queryFn: () => stateElectionAPI.scope(scheduleId),
    });
    const scope = scopeQuery.data?.data;

    useEffect(() => {
        if (!scope || initialized) return;
        const next = new Set<number>();
        const selectAll = () => scope.lgas.forEach((lga) => lga.wards.forEach((ward) => next.add(ward.id)));
        const verification = scope.verification;

        const constituencyIds = verification?.constituency_ids?.length
            ? verification.constituency_ids
            : scope.constituencies.map((item) => item.id);
        setSelectedConstituencies(new Set(constituencyIds));

        if (!verification) {
            selectAll();
        } else {
            const lgaIds = new Set(verification.scope_lga_ids);
            const wardIds = new Set(verification.scope_ward_ids);
            if (wardIds.size > 0) {
                scope.lgas.forEach((lga) => lga.wards.forEach((ward) => {
                    if (wardIds.has(ward.id)) next.add(ward.id);
                }));
            } else if (lgaIds.size > 0) {
                scope.lgas.forEach((lga) => {
                    if (lgaIds.has(lga.id)) lga.wards.forEach((ward) => next.add(ward.id));
                });
            } else {
                selectAll();
            }
            setNote(verification.note ?? '');
        }

        setSelectedWards(next);
        setInitialized(true);
    }, [scope, initialized]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        closeRef.current?.focus();
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    const toggleWard = (id: number) => {
        setSelectedWards((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleLga = (lga: StateElectionScope['lgas'][number]) => {
        setSelectedWards((prev) => {
            const next = new Set(prev);
            const allSelected = lga.wards.length > 0 && lga.wards.every((ward) => next.has(ward.id));
            lga.wards.forEach((ward) => {
                if (allSelected) next.delete(ward.id);
                else next.add(ward.id);
            });
            return next;
        });
    };

    const summary = useMemo(() => {
        if (!scope) return { lgas: 0, wards: 0, pollingUnits: 0 };
        let lgas = 0;
        let wards = 0;
        let pollingUnits = 0;
        scope.lgas.forEach((lga) => {
            const selectedInLga = lga.wards.filter((ward) => selectedWards.has(ward.id));
            if (selectedInLga.length > 0) lgas += 1;
            wards += selectedInLga.length;
            pollingUnits += selectedInLga.reduce((sum, ward) => sum + ward.pu_count, 0);
        });
        return { lgas, wards, pollingUnits };
    }, [scope, selectedWards]);

    const verify = useMutation({
        mutationFn: () => {
            if (!scope) throw new Error('The election scope is not loaded yet.');
            const lgaIds = scope.lgas
                .filter((lga) => lga.wards.some((ward) => selectedWards.has(ward.id)))
                .map((lga) => lga.id);
            return stateElectionAPI.verify(scheduleId, {
                lga_ids: lgaIds,
                ward_ids: [...selectedWards],
                constituency_ids: [...selectedConstituencies],
                note: note.trim() || undefined,
            });
        },
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['state-admin', 'election-schedules'] }),
                queryClient.invalidateQueries({ queryKey: ['state-admin', 'election-scope', scheduleId] }),
                queryClient.invalidateQueries({ queryKey: ['admin', 'assignments'] }),
            ]);
            onClose();
        },
        onError: (reason) => setError(getApiError(reason)),
    });

    const schedule = scope?.schedule;
    const alreadyVerified = scope?.verification?.status === 'verified';

    return (
        <div className="fixed inset-0 z-[130] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="verify-election-title"
                className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-2xl"
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
                    <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">
                            <ShieldCheck size={13} aria-hidden="true" /> Configure &amp; verify
                        </p>
                        <h2 id="verify-election-title" className="mt-1 truncate text-xl font-bold text-slate-950 dark:text-white">
                            {schedule?.title ?? 'Election schedule'}
                        </h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            {schedule ? `${schedule.election_name} · ${formatDate(schedule.starts_at)}` : 'Loading election details…'}
                        </p>
                    </div>
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={onClose}
                        aria-label="Close dialog"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                        <X size={19} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5">
                    {scopeQuery.isLoading && (
                        <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500 dark:text-slate-400">
                            <Loader2 size={18} className="animate-spin" /> Loading LGAs, wards and polling units…
                        </div>
                    )}

                    {scopeQuery.isError && (
                        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
                            This election scope could not be loaded. Check your connection and try again.
                            <button type="button" onClick={() => void scopeQuery.refetch()} className="ml-2 font-semibold underline">Retry</button>
                        </div>
                    )}

                    {scope && (
                        <div className="space-y-4">
                            {alreadyVerified && (
                                <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
                                    <CheckCircle2 size={16} aria-hidden="true" /> This election is verified. Adjusting the scope below re-verifies it.
                                </p>
                            )}

                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { label: 'LGAs in state', value: scope.totals.lgas },
                                    { label: 'Wards', value: scope.totals.wards },
                                    { label: 'Polling units', value: scope.totals.polling_units },
                                ].map((stat) => (
                                    <div key={stat.label} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950">
                                        <p className="text-lg font-bold text-slate-950 dark:text-white">{formatNumber(stat.value)}</p>
                                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{stat.label}</p>
                                    </div>
                                ))}
                            </div>

                            <div>
                                <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                                    <MapPin size={15} aria-hidden="true" /> Polling-unit scope
                                </p>
                                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                                    Select the LGAs and wards that observers may be assigned to for this election.
                                </p>

                                <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-800">
                                    {scope.lgas.map((lga) => {
                                        const total = lga.wards.length;
                                        const selectedCount = lga.wards.filter((ward) => selectedWards.has(ward.id)).length;
                                        const allSelected = total > 0 && selectedCount === total;
                                        const someSelected = selectedCount > 0 && !allSelected;

                                        return (
                                            <div key={lga.id} className="rounded-lg border border-slate-200 dark:border-slate-800">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleLga(lga)}
                                                    aria-pressed={allSelected}
                                                    className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                                                >
                                                    <span className="flex items-center gap-2.5">
                                                        <span
                                                            aria-hidden="true"
                                                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${allSelected ? 'border-blue-700 bg-blue-700 text-white' : someSelected ? 'border-blue-700 bg-blue-100 text-blue-700 dark:bg-blue-950' : 'border-slate-300 dark:border-slate-600'}`}
                                                        >
                                                            {allSelected ? <Check size={14} /> : someSelected ? <Minus size={14} /> : null}
                                                        </span>
                                                        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                                                            <Building2 size={14} className="text-slate-400" aria-hidden="true" /> {lga.name}
                                                        </span>
                                                    </span>
                                                    <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                                                        {selectedCount}/{total} wards · {formatNumber(lga.pu_count)} PUs
                                                    </span>
                                                </button>

                                                {lga.wards.length > 0 && (
                                                    <div className="grid grid-cols-1 gap-1 border-t border-slate-200 px-3 py-2 dark:border-slate-800 sm:grid-cols-2">
                                                        {lga.wards.map((ward) => (
                                                            <label key={ward.id} className="flex min-h-9 cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={selectedWards.has(ward.id)}
                                                                    onChange={() => toggleWard(ward.id)}
                                                                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-950"
                                                                />
                                                                <span className="truncate">{ward.name}</span>
                                                                <span className="ml-auto shrink-0 text-[10px] text-slate-400">{ward.pu_count} PU</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {scope.constituencies.length > 0 && (
                                <div>
                                    <p className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                                        Constituencies for this election
                                    </p>
                                    <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                                        Choose the electoral seats covered by this deployment. Their linked LGAs and wards define the candidate’s geography.
                                    </p>
                                    <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-800">
                                        {scope.constituencies.map((constituency) => (
                                            <label key={constituency.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedConstituencies.has(constituency.id)}
                                                    onChange={() => setSelectedConstituencies((previous) => {
                                                        const next = new Set(previous);
                                                        if (next.has(constituency.id)) next.delete(constituency.id);
                                                        else next.add(constituency.id);
                                                        return next;
                                                    })}
                                                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-950"
                                                />
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{constituency.name}</span>
                                                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                                                        {constituency.code} · {constituency.lgas.map((lga) => `${lga.name}${lga.coverage === 'selected_wards' ? ' (selected wards)' : ''}`).join(', ')}
                                                    </span>
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div>
                                <label htmlFor="verify-note" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200">
                                    Note <span className="font-normal text-slate-500">(optional)</span>
                                </label>
                                <textarea
                                    id="verify-note"
                                    rows={2}
                                    maxLength={1000}
                                    value={note}
                                    onChange={(event) => setNote(event.target.value)}
                                    placeholder="Add any instructions for observers in this state."
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                            </div>
                        </div>
                    )}
                </div>

                <div className="border-t border-slate-200 p-5 dark:border-slate-800">
                    {error && (
                        <p role="alert" className="mb-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
                            {error}
                        </p>
                    )}
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                            Selected: <strong className="text-slate-900 dark:text-slate-100">{summary.lgas}</strong> LGAs ·{' '}
                            <strong className="text-slate-900 dark:text-slate-100">{formatNumber(summary.wards)}</strong> wards ·{' '}
                            <strong className="text-slate-900 dark:text-slate-100">{formatNumber(summary.pollingUnits)}</strong> polling units
                        </p>
                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={verify.isPending}
                                className="inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => { setError(null); verify.mutate(); }}
                                disabled={verify.isPending || scopeQuery.isLoading || scopeQuery.isError || summary.lgas === 0 || ((scope?.constituencies.length ?? 0) > 0 && selectedConstituencies.size === 0)}
                                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {verify.isPending ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} aria-hidden="true" />}
                                {alreadyVerified ? 'Save & re-verify' : 'Verify election'}
                            </button>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
};
