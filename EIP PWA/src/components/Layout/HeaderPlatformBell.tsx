import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, Circle, Loader2 } from 'lucide-react';
import { getRelativeTime } from '../../utils/formatting';
import { notificationsAPI, type AdminNotificationItem } from '../../features/Admin/api';
import { useAuthStore } from '../../store/useAuthStore';
import { enableSoundAlerts, disableSoundAlerts, playAlertTone } from '../../utils/alertSound';

/**
 * Platform (Super Admin) notification bell. Platform accounts have no tenant
 * inbox, so these notices are delivered through the database notification
 * channel — for example, a State Master Administrator confirming an election.
 */
export const HeaderPlatformBell: React.FC = () => {
    const userId = useAuthStore((state) => state.user?.id);
    const queryClient = useQueryClient();
    const [open, setOpen] = useState(false);
    const [soundOn, setSoundOn] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const seenIds = useRef<Set<string> | null>(null);

    const notifications = useQuery({
        queryKey: ['platform', 'notifications', userId],
        queryFn: () => notificationsAPI.list(),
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

    useEffect(() => {
        const list = notifications.data?.data;
        if (!list) return;
        const ids = new Set(list.map((item) => item.id));
        if (seenIds.current === null) {
            seenIds.current = ids;
            return;
        }
        const hasFresh = list.some((item) => !seenIds.current?.has(item.id) && item.read_at === null);
        ids.forEach((id) => seenIds.current?.add(id));
        if (hasFresh && soundOn) {
            playAlertTone(1040, 0.5, 0.16);
        }
    }, [notifications.data, soundOn]);

    const invalidate = () => {
        void queryClient.invalidateQueries({ queryKey: ['platform', 'notifications', userId] });
    };

    const markRead = useMutation({
        mutationFn: (id: string) => notificationsAPI.markRead(id),
        onSuccess: invalidate,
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

    const messageOf = (item: AdminNotificationItem): string => {
        const message = item.data?.message;
        return typeof message === 'string' ? message : 'Platform notification';
    };

    const items = notifications.data?.data ?? [];
    const unread = items.filter((item) => item.read_at === null).length;

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Platform notifications${unread > 0 ? `, ${unread} unread` : ''}`}
                className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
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
                    className="absolute right-0 z-[120] mt-2 w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-slate-200 shadow-2xl"
                >
                    <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                        <div>
                            <p className="text-sm font-bold text-white">Platform notifications</p>
                            <p className="text-xs text-slate-400">
                                {unread > 0 ? `${unread} unread` : 'You are all caught up'}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => void toggleSound()}
                            aria-pressed={soundOn}
                            aria-label={soundOn ? 'Disable notification sound' : 'Enable notification sound'}
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${soundOn ? 'border-emerald-700 text-emerald-400' : 'border-slate-700 text-slate-400'} hover:bg-slate-800`}
                        >
                            {soundOn ? <BellRing size={15} aria-hidden="true" /> : <Bell size={15} aria-hidden="true" />}
                        </button>
                    </div>

                    <div className="max-h-96 overflow-y-auto p-1.5">
                        {notifications.isLoading && (
                            <div className="flex items-center justify-center gap-2 px-3 py-8 text-sm text-slate-400">
                                <Loader2 size={16} className="animate-spin" /> Loading notifications…
                            </div>
                        )}

                        {notifications.isError && (
                            <div className="px-3 py-8 text-center text-sm text-rose-300">
                                Notifications are unavailable.
                                <button type="button" onClick={() => void notifications.refetch()} className="ml-1 font-semibold underline">Retry</button>
                            </div>
                        )}

                        {notifications.isSuccess && items.length === 0 && (
                            <p className="px-3 py-8 text-center text-sm text-slate-400">No notifications yet.</p>
                        )}

                        {items.map((item) => {
                            const isUnread = item.read_at === null;
                            return (
                                <div
                                    key={item.id}
                                    role="menuitem"
                                    tabIndex={0}
                                    onClick={() => { if (isUnread) markRead.mutate(item.id); }}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter' || event.key === ' ') {
                                            event.preventDefault();
                                            if (isUnread) markRead.mutate(item.id);
                                        }
                                    }}
                                    className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${isUnread ? 'bg-slate-800/70 hover:bg-slate-800' : 'hover:bg-slate-800/50'}`}
                                >
                                    <Circle
                                        size={8}
                                        aria-label={isUnread ? 'Unread' : 'Read'}
                                        className={`mt-1.5 shrink-0 ${isUnread ? 'fill-blue-400 text-blue-400' : 'text-slate-600'}`}
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center justify-between gap-2">
                                            <strong className="truncate text-sm font-semibold text-white">
                                                {typeof item.data?.title === 'string' ? item.data.title : 'Election confirmed'}
                                            </strong>
                                            <span className="shrink-0 text-[11px] text-slate-400">{getRelativeTime(item.created_at)}</span>
                                        </span>
                                        <span className="mt-0.5 block text-xs leading-relaxed text-slate-300">{messageOf(item)}</span>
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
