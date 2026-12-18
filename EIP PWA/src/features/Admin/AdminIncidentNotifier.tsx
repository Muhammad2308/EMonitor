import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { inboxAPI, type AdminInboxItem } from './api';

const incidentIdFor = (item: AdminInboxItem): string | null => {
  const data = item.data;
  if (!data || data.type !== 'incident_reported') return null;
  const raw = data.incident_id;
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
};

/**
 * Floating situation-room banner for new incident reports.
 *
 * It reads the shared inbox query (`['admin','inbox',userId]`) — the single
 * alert source — so it performs no extra polling of its own. The header bell
 * owns the poll cadence, the alert tone and the sound preference; this component
 * only renders a prominent visual banner pointing at the new incident.
 */
export const AdminIncidentNotifier: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const userId = user?.id;
  const isSuperAdmin = user?.role === 'cybernet_superadmin' || user?.role_type === 'cybernet_superadmin';

  const [message, setMessage] = useState('');
  const [incidentId, setIncidentId] = useState<string | null>(null);
  const seenIds = useRef<Set<string> | null>(null);
  const alertTimer = useRef<number | null>(null);

  const inbox = useQuery({
    queryKey: ['admin', 'inbox', userId],
    queryFn: () => inboxAPI.list(),
    refetchInterval: 60_000,
    enabled: !isSuperAdmin && userId !== undefined,
    retry: false,
  });

  useEffect(() => {
    const alerts = inbox.data?.alerts;
    if (!alerts) return;
    const ids = new Set(alerts.map((item) => item.id));
    if (seenIds.current === null) {
      seenIds.current = ids;
      return;
    }

    const fresh = alerts.filter(
      (item) => !seenIds.current?.has(item.id) && item.read_at === null && incidentIdFor(item) !== null,
    );
    ids.forEach((id) => seenIds.current?.add(id));
    if (fresh.length === 0) return;

    const item = fresh[0];
    setIncidentId(incidentIdFor(item));
    setMessage(item.title || 'New election incident report');
    if (alertTimer.current !== null) window.clearTimeout(alertTimer.current);
    alertTimer.current = window.setTimeout(() => setMessage(''), 12_000);
  }, [inbox.data]);

  useEffect(() => () => {
    if (alertTimer.current !== null) window.clearTimeout(alertTimer.current);
  }, []);

  if (isSuperAdmin || !message) {
    return null;
  }

  return (
    <div className="fixed right-4 top-20 z-[100] flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2">
      <Link
        to={incidentId ? `/admin/incidents?incident=${encodeURIComponent(incidentId)}` : '/admin/incidents'}
        className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-slate-950/95 px-4 py-3 text-sm font-semibold text-rose-100 shadow-2xl hover:border-rose-300"
      >
        <AlertTriangle size={16} className="mt-0.5 shrink-0 text-rose-300" aria-hidden="true" />
        <span>{message} · View</span>
      </Link>
    </div>
  );
};

export default AdminIncidentNotifier;
