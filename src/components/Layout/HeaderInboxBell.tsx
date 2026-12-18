import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BarChart3, Bell, BellRing, ClipboardCheck, CheckCircle2, CheckCheck, Circle, Loader2 } from 'lucide-react';
import { getRelativeTime } from '../../utils/formatting';
import { inboxAPI, stateElectionAPI, type AdminInboxItem, type AdminInboxResponse } from '../../features/Admin/api';
import { useAuthStore } from '../../store/useAuthStore';
import { disableSoundAlerts, enableSoundAlerts, isSoundEnabled, playAlertTone } from '../../utils/alertSound';

/**
 * Header inbox bell. Surfaces tenant-scoped notices (for example, an election
 * schedule published by the platform that the State Master Administrator must
 * confirm) with an unread badge and submenu.
 */
export const HeaderInboxBell: React.FC = () => {
    const userId = useAuthStore((state) => state.user?.id);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [open, setOpen] = useState(false);
    const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
    const [confirmError, setConfirmError] = useState('');
    const ref = useRef<HTMLDivElement>(null);
    const seenIds = useRef<Set<string> | null>(null);

    const inbox = useQuery({
        queryKey: ['admin', 'inbox', userId],
        queryFn: () => inboxAPI.list(),
        refetchInterval: 60_000,
        enabled: userId !== undefined,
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

    // Chime when a new unread notice arrives (after the first load baseline).
    // Reads the lossless `alerts` feed so bursts larger than the 50-item page are
    // never missed. Incident reports get a distinct two-tone so state admins can
    // recognise a field report without watching the screen.
    useEffect(() => {
        const alerts = inbox.data?.alerts;
        if (!alerts) return;
        const ids = new Set(alerts.map((item) => item.id));
        if (seenIds.current === null) {
            seenIds.current = ids;
            return;
        }
        const fresh = alerts.filter((item) => !seenIds.current?.has(item.id) && item.read_at === null);
        ids.forEach((id) => seenIds.current?.add(id));
        if (fresh.length === 0 || !soundOn) return;
        if (fresh.some((item) => incidentIdFor(item) !== null)) {
            playAlertTone(1180, 0.18, 0.18);
            window.setTimeout(() => playAlertTone(1560, 0.34, 0.18), 200);
        } else {
            playAlertTone(1040, 0.5, 0.16);
        }
    }, [inbox.data, soundOn]);

    const invalidate = () => {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'inbox', userId] });
    };

    const markRead = useMutation({
        mutationFn: (id: string) => inboxAPI.markRead(id),
        onSuccess: invalidate,
    });

    const markAll = useMutation({
        mutationFn: () => inboxAPI.markAllRead(),
        onSuccess: invalidate,
    });

    const confirm = useMutation({
        mutationFn: ({ scheduleId }: { itemId: string; scheduleId: number }) =>
            stateElectionAPI.verify(scheduleId, {}),
        onSuccess: (_data, variables) => {
            setConfirmError('');
            // Remove the prompt immediately, then confirm against the server.
            queryClient.setQueryData<AdminInboxResponse>(['admin', 'inbox', userId], (current) => {
                if (!current) return current;
                return {
                    data: current.data.filter((item) => item.id !== variables.itemId),
                    unread_count: Math.max(0, current.unread_count - 1),
                };
            });
            void queryClient.invalidateQueries({ queryKey: ['admin', 'inbox', userId] });
            void queryClient.invalidateQueries({ queryKey: ['state-admin', 'election-schedules'] });
        },
        onError: () => {
            setConfirmError('Could not confirm this election. Please try again.');
        },
    });

    const toggleSound = async () => {
        if (soundOn) {
            disableSoundAlerts();
            setSoundOn(false);
            return;
        }
        const ready = await enableSoundAlerts();
        if (ready) {
            setSoundOn(true);
            playAlertTone(1040, 0.3, 0.12);
        }
    };

    const scheduleIdFor = (item: AdminInboxItem): number | null => {
        const data = item.data;
        if (!data || data.type !== 'election_schedule_set') return null;
        const raw = data.election_schedule_id;
        const id = typeof raw === 'number' ? raw : Number(raw);
        return Number.isFinite(id) ? id : null;
    };

    // Polling-unit evidence submitted by a field observer, awaiting this reviewer.
    const submissionIdFor = (item: AdminInboxItem): number | null => {
        const data = item.data;
        if (!data || data.type !== 'polling_unit_verification') return null;
        const raw = data.submission_id;
        const id = typeof raw === 'number' ? raw : Number(raw);
        return Number.isFinite(id) ? id : null;
    };

    // An incident report raised by a field observer (deep-links the review modal).
    const incidentIdFor = (item: AdminInboxItem): string | null => {
        const data = item.data;
        if (!data || data.type !== 'incident_reported') return null;
        const raw = data.incident_id;
        return typeof raw === 'string' && raw.length > 0 ? raw : null;
    };

    // An EC08 election result uploaded by a field operative (deep-links its verification).
    const resultIdFor = (item: AdminInboxItem): number | null => {
        const data = item.data;
        if (!data || data.type !== 'election_result_submitted') return null;
        const raw = data.result_id;
        const id = typeof raw === 'number' ? raw : Number(raw);
        return Number.isFinite(id) ? id : null;
    };

    const items = inbox.data?.data ?? [];
    const unread = inbox.data?.unread_count ?? 0;
    const pendingId = confirm.isPending ? confirm.variables?.itemId : undefined;

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
                className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
                <Bell size={18} aria-hidden="true" />
                {unread > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                        {unread > 99 ? '99+' : unread}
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
                            <p className="text-sm font-bold text-slate-900 dark:text-white">Notifications</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {unread > 0 ? `${unread} unread` : 'You are all caught up'}
                            </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => void toggleSound()}
                                aria-pressed={soundOn}
                                aria-label={soundOn ? 'Disable notification sound' : 'Enable notification sound'}
                                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${soundOn ? 'border-emerald-300 text-emerald-600 dark:border-emerald-700 dark:text-emerald-400' : 'border-slate-300 text-slate-500 dark:border-slate-700 dark:text-slate-400'} hover:bg-slate-50 dark:hover:bg-slate-800`}
                            >
                                {soundOn ? <BellRing size={15} aria-hidden="true" /> : <Bell size={15} aria-hidden="true" />}
                            </button>
                            {unread > 0 && (
                                <button
                                    type="button"
                                    onClick={() => markAll.mutate()}
                                    disabled={markAll.isPending}
                                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <CheckCheck size={13} aria-hidden="true" /> Mark all read
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="max-h-96 overflow-y-auto p-1.5">
                        {inbox.isLoading && (
                            <div className="flex items-center justify-center gap-2 px-3 py-8 text-sm text-slate-500 dark:text-slate-400">
                                <Loader2 size={16} className="animate-spin" /> Loading notifications…
                            </div>
                        )}

                        {inbox.isError && (
                            <div className="px-3 py-8 text-center text-sm text-rose-600 dark:text-rose-300">
                                Notifications are unavailable.
                                <button type="button" onClick={() => void inbox.refetch()} className="ml-1 font-semibold underline">Retry</button>
                            </div>
                        )}

                        {confirmError && (
                            <p role="alert" className="mx-1.5 mb-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                                {confirmError}
                            </p>
                        )}

                        {inbox.isSuccess && items.length === 0 && (
                            <p className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                                No notifications yet.
                            </p>
                        )}

                        {items.map((item) => {
                            const isUnread = item.read_at === null;
                            const scheduleId = scheduleIdFor(item);
                            const submissionId = submissionIdFor(item);
                            const incidentId = incidentIdFor(item);
                            const resultId = resultIdFor(item);
                            const isPending = pendingId === item.id;
                            const activation = () => {
                                setConfirmError('');
                                if (scheduleId !== null) {
                                    confirm.mutate({ itemId: item.id, scheduleId });
                                    return;
                                }
                                // Open the verification modal for the submitted evidence.
                                if (submissionId !== null) {
                                    if (isUnread) markRead.mutate(item.id);
                                    setOpen(false);
                                    navigate(`/admin/polling-units?review=${submissionId}`);
                                    return;
                                }
                                // Open the incident review modal for a field report.
                                if (incidentId !== null) {
                                    if (isUnread) markRead.mutate(item.id);
                                    setOpen(false);
                                    navigate(`/admin/incidents?incident=${encodeURIComponent(incidentId)}`);
                                    return;
                                }
                                // Open the EC08 result review modal for a summary upload.
                                if (resultId !== null) {
                                    if (isUnread) markRead.mutate(item.id);
                                    setOpen(false);
                                    navigate(`/admin/results?result=${resultId}`);
                                    return;
                                }
                                if (isUnread) markRead.mutate(item.id);
                            };
                            return (
                                <div
                                    key={item.id}
                                    role="menuitem"
                                    tabIndex={0}
                                    onClick={activation}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter' || event.key === ' ') {
                                            event.preventDefault();
                                            activation();
                                        }
                                    }}
                                    className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${isUnread ? 'bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-950' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                                >
                                    <Circle
                                        size={8}
                                        aria-label={isUnread ? 'Unread' : 'Read'}
                                        className={`mt-1.5 shrink-0 ${isUnread ? 'fill-blue-600 text-blue-600' : 'text-slate-300 dark:text-slate-600'}`}
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center justify-between gap-2">
                                            <strong className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.title}</strong>
                                            <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">{getRelativeTime(item.created_at)}</span>
                                        </span>
                                        <span className="mt-0.5 block text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.body}</span>
                                        {scheduleId !== null && (
                                            <span className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white hover:bg-blue-700">
                                                {isPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />}
                                                {isPending ? 'Confirming…' : 'Confirm election'}
                                            </span>
                                        )}
                                        {submissionId !== null && (
                                            <span className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white hover:bg-blue-700">
                                                <ClipboardCheck size={14} aria-hidden="true" />
                                                Review &amp; verify
                                            </span>
                                        )}
                                        {incidentId !== null && (
                                            <span className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700">
                                                <AlertTriangle size={14} aria-hidden="true" />
                                                View incident
                                            </span>
                                        )}
                                        {resultId !== null && (
                                            <span className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white hover:bg-blue-700">
                                                <BarChart3 size={14} aria-hidden="true" />
                                                Review result
                                            </span>
                                        )}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};
