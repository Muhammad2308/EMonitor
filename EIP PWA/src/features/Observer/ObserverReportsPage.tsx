import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock3, FileText, RefreshCw, UploadCloud } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import api from '../../api';
import { syncManager } from '../../api/SyncManager';
import { db, type Incident, type QueuedAction } from '../../storage/db';
import { useAuthStore } from '../../store/useAuthStore';
import { useMyAssignment } from '../Assignments/useMyAssignment';
import { pollingUnitSubmissionsAPI, type PollingUnitSubmission } from '../PollingUnits/api';

interface IncidentRecord {
  id: string;
  category_id: number;
  category_name: string | null;
  severity: string;
  status: string;
  polling_unit_id: number;
  polling_unit?: { name?: string; pu_code?: string; ward?: string; lga?: string } | null;
  description: string | null;
  incident_time: string | null;
  media_count?: number;
}

interface IncidentResponse {
  data: IncidentRecord[];
}

const dateLabel = (value: string | null | undefined) => {
  if (!value) return 'Time unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleString();
};

const statusLabel = (status: string) => {
  if (status === 'synced') return 'Received by server';
  if (status === 'pending') return 'Waiting to sync';
  if (status === 'failed') return 'Sync needs attention';
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Changes requested';
  return status.replaceAll('_', ' ');
};

const statusClass = (status: string) => {
  if (status === 'synced' || status === 'approved') return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200';
  if (status === 'pending') return 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  if (status === 'rejected' || status === 'failed' || status === 'conflict') return 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200';
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200';
};

export const ObserverReportsPage: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const { assignments } = useMyAssignment();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedIncidentId = searchParams.get('incident');
  const [retryError, setRetryError] = React.useState('');

  const incidents = useQuery({
    queryKey: ['observer', 'reports', userId],
    queryFn: () => api.get<IncidentResponse>('/incidents', { params: { limit: 100 } }),
    enabled: userId !== undefined,
  });
  const submissions = useQuery({
    queryKey: ['polling-units', 'mine', userId],
    queryFn: pollingUnitSubmissionsAPI.mine,
    enabled: userId !== undefined,
  });
  const localIncidents = useLiveQuery(
    () => userId ? db.incidents.where('user_id').equals(userId).reverse().sortBy('created_at') : Promise.resolve([] as Incident[]),
    [userId],
    [] as Incident[],
  );
  const queue = useLiveQuery(
    () => db.queued_actions.toArray(),
    [],
    [] as QueuedAction[],
  );

  const retryAction = async (actionId: string) => {
    try {
      await syncManager.retryAction(actionId);
      await queryClient.invalidateQueries({ queryKey: ['observer', 'reports', userId] });
      setRetryError('');
    } catch (error) {
      setRetryError(error instanceof Error ? error.message : 'The queued item could not be retried.');
    }
  };

  const serverIncidents = incidents.data?.data ?? [];
  const serverIds = new Set(serverIncidents.map((item) => item.id));
  const pendingIncidents = (localIncidents ?? []).filter((item) => !serverIds.has(item.id));
  const localIncidentIds = new Set((localIncidents ?? []).map((item) => item.id));
  const assignedPollingUnitIds = new Set(assignments.map((item) => item.polling_unit_id));
  const failedActions = (queue ?? []).filter((action) => {
    if (action.status !== 'failed' && action.status !== 'conflict') return false;
    const ownerId = Number(action.payload.user_id ?? action.payload.observer_id);
    if (ownerId === userId) return true;
    if (action.depends_on_incident_id && localIncidentIds.has(action.depends_on_incident_id)) return true;
    const pollingUnitId = Number(action.payload.polling_unit_id);
    return Number.isSafeInteger(pollingUnitId) && assignedPollingUnitIds.has(pollingUnitId);
  });
  const submissionItems: PollingUnitSubmission[] = submissions.data?.data ?? [];

  return (
    <ObserverLayout title="My reports" subtitle="INCIDENTS · LOCATION REVIEWS" onRefresh={() => {
      void incidents.refetch();
      void submissions.refetch();
    }}>
      <div className="space-y-5">
        <section className="grid gap-3 sm:grid-cols-3">
          <SummaryCard label="Incidents received" value={serverIncidents.length} icon={CheckCircle2} />
          <SummaryCard label="Waiting to sync" value={pendingIncidents.length} icon={Clock3} />
          <SummaryCard label="Location submissions" value={submissionItems.length} icon={UploadCloud} />
        </section>

        {selectedIncidentId && (
          <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200">
            Showing your report history. The notification referred to incident <span className="font-mono">{selectedIncidentId}</span>.
          </p>
        )}

        {incidents.isError && (
          <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
            Incident history could not be loaded: {incidents.error instanceof Error ? incidents.error.message : 'Try again when connected.'}
          </p>
        )}
        {submissions.isError && (
          <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
            Location-review history could not be loaded: {submissions.error instanceof Error ? submissions.error.message : 'Try again when connected.'}
          </p>
        )}

        {failedActions.length > 0 && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/60">
            <h2 className="flex items-center gap-2 font-bold text-amber-950 dark:text-amber-100"><AlertCircle size={18} /> Sync needs attention</h2>
            <p className="mt-1 text-sm text-amber-900 dark:text-amber-200">Retry failed items when you have a stable connection. Items rejected by the server need review, not automatic retry.</p>
            <ul className="mt-3 space-y-2">
              {failedActions.map((action) => (
                <li key={action.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/70 p-3 text-sm dark:bg-slate-900/70">
                  <span>{action.type.replaceAll('_', ' ')} · {action.status === 'conflict' ? 'Server review required' : 'Failed'} · {dateLabel(action.created_at)}</span>
                  {action.status === 'failed' && <button type="button" onClick={() => void retryAction(action.id)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-amber-400 px-3 font-bold text-amber-950 hover:bg-amber-100 dark:text-amber-100 dark:hover:bg-amber-900">
                    <RefreshCw size={14} /> Retry
                  </button>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {retryError && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">{retryError}</p>}

        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Incident reports</p>
              <h2 className="mt-1 text-lg font-black">Reports sent by you</h2>
            </div>
            <FileText className="text-slate-400" size={20} aria-hidden="true" />
          </div>
          {incidents.isLoading && <p className="mt-4 text-sm text-slate-500">Loading incident history…</p>}
          {!incidents.isLoading && serverIncidents.length === 0 && pendingIncidents.length === 0 && !incidents.isError && (
            <p className="mt-4 text-sm text-slate-500">No incident reports yet. Reports you submit for an eligible assignment will appear here.</p>
          )}
          <div className="mt-3 space-y-3">
            {pendingIncidents.map((item) => (
              <IncidentCard key={item.id} local={item} />
            ))}
            {serverIncidents.map((item) => (
              <IncidentCard key={item.id} server={item} highlighted={item.id === selectedIncidentId} />
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Polling unit verification</p>
          <h2 className="mt-1 text-lg font-black">Location evidence and decisions</h2>
          {submissions.isLoading && <p className="mt-4 text-sm text-slate-500">Loading location reviews…</p>}
          {!submissions.isLoading && submissionItems.length === 0 && !submissions.isError && (
            <p className="mt-4 text-sm text-slate-500">No location submissions yet.</p>
          )}
          <div className="mt-3 space-y-3">
            {submissionItems.map((item) => (
              <article key={item.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold">{item.polling_unit?.name ?? item.proposed_name ?? 'Assigned polling unit'}</h3>
                    <p className="mt-1 text-xs text-slate-500">{item.polling_unit?.pu_code ?? 'Code pending'} · {dateLabel(item.created_at)}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${statusClass(item.status)}`}>{statusLabel(item.status)}</span>
                </div>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  GPS {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)} · accuracy ±{Math.round(item.accuracy_m)} m · {item.photos?.length ?? 0} photo(s)
                </p>
                {item.review_note && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800"><strong>Reviewer note:</strong> {item.review_note}</p>}
                {item.status === 'rejected' && (
                  <button type="button" onClick={() => navigate(`/register-polling-unit?pu=${item.polling_unit_id ?? ''}`)} className="mt-3 min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-bold dark:border-slate-700">Review and update evidence</button>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </ObserverLayout>
  );
};

function IncidentCard({ local, server, highlighted = false }: {
  local?: Incident;
  server?: IncidentRecord;
  highlighted?: boolean;
}) {
  const status = server?.status ?? local?.sync_status ?? 'pending';
  const title = server?.category_name ?? `Incident category ${server?.category_id ?? local?.category_id ?? ''}`;
  const description = server?.description ?? local?.description ?? 'No description provided.';
  const time = server?.incident_time ?? local?.incident_time;
  return (
    <article className={`rounded-xl border p-4 ${highlighted ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-700'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold">{title}</h3>
          <p className="mt-1 text-xs text-slate-500">
            {server?.polling_unit?.name ?? `Polling unit ${server?.polling_unit_id ?? local?.polling_unit_id ?? ''}`} · {dateLabel(time)}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass(status)}`}>{statusLabel(status)}</span>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{description}</p>
      <p className="mt-3 text-xs text-slate-500">Reference: <span className="font-mono">{server?.id ?? local?.id}</span></p>
      {server?.media_count ? <p className="mt-1 text-xs text-slate-500">{server.media_count} evidence file(s) received</p> : null}
    </article>
  );
}

function SummaryCard({ label, value, icon: Icon }: { label: string; value: number; icon: React.ComponentType<{ size?: number; className?: string }> }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{label}</p>
        <Icon size={18} className="text-blue-700 dark:text-blue-300" aria-hidden="true" />
      </div>
      <p className="mt-2 text-3xl font-black">{value}</p>
    </div>
  );
}
