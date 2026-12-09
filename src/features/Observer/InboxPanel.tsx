import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ChevronRight, Circle } from 'lucide-react';
import { getRelativeTime } from '../../utils/formatting';
import { observerAPI, type InboxItem } from './api';
import { getNotificationRoute } from './observerPreferences';
import { useAuthStore } from '../../store/useAuthStore';

export const InboxPanel: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const inbox = useQuery({
    queryKey: ['observer', 'inbox', userId],
    queryFn: () => observerAPI.inbox(),
    refetchInterval: 60_000,
    enabled: userId !== undefined,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['observer', 'inbox', userId] });

  const markRead = useMutation({
    mutationFn: (id: string) => observerAPI.markRead(id),
    onSuccess: invalidate,
  });

  const markAll = useMutation({
    mutationFn: () => observerAPI.markAllRead(),
    onSuccess: invalidate,
  });

  const items = inbox.data?.data ?? [];
  const unread = inbox.data?.unread_count ?? 0;
  const visibleItems = filter === 'unread' ? items.filter((item) => item.read_at === null) : items;
  const openMessage = async (item: InboxItem) => {
    if (item.read_at === null) {
      try {
        await markRead.mutateAsync(item.id);
      } catch {
        return;
      }
    }
    navigate(getNotificationRoute(item.data));
  };

  return (
    <section id="inbox" aria-labelledby="inbox-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Messages</p>
          <div className="flex items-center gap-2 mt-0.5">
            <h2 id="inbox-heading" className="text-lg font-bold text-slate-900 dark:text-white">Field inbox</h2>
            {unread > 0 && (
              <span
                className="inline-flex items-center justify-center rounded-full bg-blue-700 px-2 py-0.5 text-xs font-bold text-white"
                aria-label={`${unread} unread`}
              >
                {unread}
              </span>
            )}
          </div>
        </div>

        {unread > 0 && (
          <button
            type="button"
            onClick={() => markAll.mutate()}
            disabled={markAll.isPending}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <CheckCheck size={13} aria-hidden="true" /> Mark all read
          </button>
        )}
      </div>

      {inbox.isLoading && <p className="py-4 text-sm text-slate-500">Loading messages…</p>}
      {inbox.isError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">Inbox is unavailable. Check your connection and retry.</p>}
      {markRead.isError && <p role="alert" className="mb-3 text-sm text-rose-700 dark:text-rose-300">This message could not be marked as read.</p>}
      {markAll.isError && <p role="alert" className="mb-3 text-sm text-rose-700 dark:text-rose-300">Messages could not be marked as read.</p>}
      <div className="mb-3 flex gap-2" role="group" aria-label="Filter inbox messages">
        {(['all', 'unread'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`min-h-10 rounded-full px-3 text-xs font-bold capitalize ${filter === value ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
          >
            {value}{value === 'unread' ? ` (${unread})` : ''}
          </button>
        ))}
      </div>
      {!inbox.isLoading && visibleItems.length === 0 && (
        <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
          {filter === 'unread' ? 'No unread messages.' : 'You’re all caught up. Assignments, location decisions, and incident updates will appear here.'}
        </p>
      )}

      <ul className="space-y-2.5">
        {visibleItems.map((item: InboxItem) => {
          const isUnread = item.read_at === null;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => void openMessage(item)}
                className={`flex min-h-16 w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  isUnread
                    ? 'border-blue-200 bg-blue-50 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/50 dark:hover:bg-blue-950'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:hover:bg-slate-900'
                }`}
              >
                <div className="flex items-center gap-2 pt-1 shrink-0">
                  <Circle
                    size={8}
                    aria-label={isUnread ? 'Unread' : 'Read'}
                    className={isUnread ? 'fill-blue-600 text-blue-600' : 'text-slate-400'}
                  />
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${isUnread ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>
                    <Bell size={15} aria-hidden="true" />
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="truncate text-sm font-bold text-slate-900 dark:text-white">{item.title}</strong>
                    <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{getRelativeTime(item.created_at)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">{item.body}</p>
                </div>
                <ChevronRight className="shrink-0 text-slate-400 dark:text-slate-600" size={16} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
