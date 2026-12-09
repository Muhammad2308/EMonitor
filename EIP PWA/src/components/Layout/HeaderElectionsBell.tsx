import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, ChevronRight, Loader2, Users } from 'lucide-react';
import { stateElectionAPI } from '../../features/Admin/api';
import { formatDate, getRelativeTime } from '../../utils/formatting';
import { VerifyElectionModal } from './VerifyElectionModal';

const STATUS_META: Record<string, { dot: string; label: string; text: string }> = {
    active: { dot: 'bg-emerald-500', label: 'Active', text: 'text-emerald-600 dark:text-emerald-400' },
    scheduled: { dot: 'bg-amber-500', label: 'Scheduled', text: 'text-amber-600 dark:text-amber-400' },
    postponed: { dot: 'bg-orange-500', label: 'Postponed', text: 'text-orange-600 dark:text-orange-400' },
    closed: { dot: 'bg-slate-400', label: 'Closed', text: 'text-slate-500 dark:text-slate-400' },
    cancelled: { dot: 'bg-rose-500', label: 'Cancelled', text: 'text-rose-600 dark:text-rose-400' },
};

const statusMeta = (status: string) => STATUS_META[status] ?? STATUS_META.scheduled;

/**
 * Header bell listing the election schedules the Super Admin published for the
 * administrator's state. Clicking a schedule opens the configure/verify modal.
 */
export const HeaderElectionsBell: React.FC = () => {
    const [open, setOpen] = useState(false);
    const [verifyingId, setVerifyingId] = useState<number | null>(null);
    const ref = useRef<HTMLDivElement>(null);

    const schedules = useQuery({
        queryKey: ['state-admin', 'election-schedules'],
        queryFn: () => stateElectionAPI.schedules(),
        refetchInterval: 60_000,
        staleTime: 30_000,
    });

    useEffect(() => {
        if (!open) return;
        const onDoc = (event: MouseEvent) => {
            if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onDoc);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDoc);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const rows = schedules.data?.data ?? [];
    const pending = rows.filter((row) => row.verification_status !== 'verified').length;

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Elections${pending > 0 ? `, ${pending} awaiting verification` : ''}`}
                className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
                <CalendarClock size={18} aria-hidden="true" />
                {pending > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                        {pending > 99 ? '99+' : pending}
                    </span>
                )}
            </button>

            {open && (
                <div
                    role="menu"
                    className="absolute right-0 z-[120] mt-2 w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
                >
                    <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                        <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">State elections</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Scheduled for your state · configure &amp; verify</p>
                        </div>
                        {pending > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                                {pending} pending
                            </span>
                        )}
                    </div>

                    <div className="max-h-96 overflow-y-auto p-1.5">
                        {schedules.isLoading && (
                            <div className="flex items-center justify-center gap-2 px-3 py-8 text-sm text-slate-500 dark:text-slate-400">
                                <Loader2 size={16} className="animate-spin" /> Loading elections…
                            </div>
                        )}

                        {schedules.isError && (
                            <div className="px-3 py-8 text-center text-sm text-rose-600 dark:text-rose-300">
                                Could not load elections.
                                <button type="button" onClick={() => void schedules.refetch()} className="ml-1 font-semibold underline">Retry</button>
                            </div>
                        )}

                        {schedules.isSuccess && rows.length === 0 && (
                            <p className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                                No election is scheduled for your state yet.
                            </p>
                        )}

                        {rows.map((row) => {
                            const meta = statusMeta(row.status);
                            const verified = row.verification_status === 'verified';
                            return (
                                <button
                                    key={row.id}
                                    type="button"
                                    role="menuitem"
                                    onClick={() => { setOpen(false); setVerifyingId(row.id); }}
                                    className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${meta.dot}`} aria-hidden="true" />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center justify-between gap-2">
                                            <strong className="truncate text-sm font-semibold text-slate-900 dark:text-white">{row.title}</strong>
                                            <span className={`shrink-0 text-[11px] font-semibold ${meta.text}`}>{meta.label}</span>
                                        </span>
                                        <span className="mt-0.5 block truncate text-xs text-slate-600 dark:text-slate-400">
                                            {row.election_name} · {formatDate(row.starts_at)}
                                        </span>
                                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                            {verified ? (
                                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                                                    <CheckCircle2 size={12} aria-hidden="true" /> Verified {row.verified_at ? getRelativeTime(row.verified_at) : ''}
                                                </span>
                                            ) : (
                                                <span className="font-semibold text-amber-600 dark:text-amber-400">Needs verification</span>
                                            )}
                                            <span>· {row.coverage.lgas} LGAs · {row.coverage.polling_units} PUs</span>
                                            <span className="inline-flex items-center gap-1"><Users size={11} aria-hidden="true" /> {row.assigned_observers}</span>
                                        </span>
                                    </span>
                                    <ChevronRight size={16} className="mt-1 shrink-0 text-slate-400" aria-hidden="true" />
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {verifyingId !== null && (
                <VerifyElectionModal scheduleId={verifyingId} onClose={() => setVerifyingId(null)} />
            )}
        </div>
    );
};
