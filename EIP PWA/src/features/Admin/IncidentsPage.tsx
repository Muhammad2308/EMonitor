import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, MapPin, RefreshCw, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import AdminLayout from '../../components/Layout/AdminLayout';
import { Badge } from '../../components/UI';
import api from '../../api';
import { incidentsAPI } from './api';
import type { AdminIncident } from './api';
import { formatDateTime, getRelativeTime } from '../../utils/formatting';

const severityVariant: Record<string, 'danger' | 'warning' | 'default' | 'info'> = {
  critical: 'danger',
  high: 'warning',
  medium: 'info',
  low: 'default',
};

const statusVariant: Record<string, 'default' | 'warning' | 'success' | 'danger' | 'info'> = {
  open: 'warning',
  investigating: 'info',
  resolved: 'success',
  dismissed: 'default',
};

export const IncidentsPage: React.FC = () => {
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedIncidentId = searchParams.get('incident');

  const incidents = useQuery({
    queryKey: ['admin', 'incidents', severity, status, search],
    queryFn: () => incidentsAPI.list({
      severity: severity || undefined,
      status: status || undefined,
      search: search.trim() || undefined,
      limit: 50,
    }),
    refetchInterval: 60_000,
  });

  const list = incidents.data?.data ?? [];
  const closeDetails = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('incident');
    setSearchParams(next, { replace: true });
  };

  return (
    <AdminLayout>
      <div className="mx-auto flex max-w-7xl flex-col gap-6 pb-8">
        <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">Scoped election operations</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">Incident reports</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Review reports and evidence available within your administrative scope.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {incidents.dataUpdatedAt ? `Updated ${formatDateTime(new Date(incidents.dataUpdatedAt).toISOString())}` : 'Not refreshed yet'} · auto-refresh every 60 seconds
            </p>
            <button type="button" onClick={() => void incidents.refetch()} disabled={incidents.isFetching} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <RefreshCw size={15} className={incidents.isFetching ? 'animate-spin' : ''} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </header>

        <section aria-label="Filter incident reports" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1fr)_12rem_12rem]">
          <label>
            <span className="sr-only">Search incident descriptions</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search incident description" className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </label>
          <label>
            <span className="sr-only">Filter by severity</span>
            <select value={severity} onChange={(event) => setSeverity(event.target.value)} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              <option value="">All severities</option>
              {['low', 'medium', 'high', 'critical'].map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              <option value="">All statuses</option>
              {['open', 'investigating', 'resolved', 'dismissed'].map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
            </select>
          </label>
        </section>

        {incidents.isError && (
          <section role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-100">
            <p className="font-semibold">Incident reports could not be loaded.</p>
            <p className="mt-1">Check your connection or permissions, then retry.</p>
            <button type="button" onClick={() => void incidents.refetch()} className="mt-3 min-h-10 rounded-lg border border-rose-300 px-3 font-semibold dark:border-rose-800">Try again</button>
          </section>
        )}

        {incidents.isLoading && <div role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">Loading incident reports…</div>}

        {incidents.isSuccess && list.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">No incident reports match these filters.</div>
        )}

        {incidents.isSuccess && list.length > 0 && (
          <>
            <ul className="space-y-3 md:hidden">
              {list.map((incident) => <li key={incident.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-950 dark:text-white">{incident.category_name}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{getRelativeTime(incident.incident_time)} · {incident.polling_unit?.name ?? 'Polling unit unavailable'}</p>
                  </div>
                  <Badge variant={severityVariant[incident.severity] ?? 'default'}>{incident.severity}</Badge>
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{incident.description ?? 'No description supplied.'}</p>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <span className="text-xs text-slate-600 dark:text-slate-400">{incident.reporter?.name ?? 'Observer unavailable'} · {incident.media?.length ?? 0} evidence files</span>
                  <button type="button" onClick={() => setSearchParams({ incident: incident.id })} className="min-h-10 rounded-lg bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800">View details</button>
                </div>
              </li>)}
            </ul>

            <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:block">
              <table className="w-full min-w-[900px] text-left">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                  <tr>{['Reported', 'Incident', 'Severity', 'Status', 'Polling unit', 'Observer', 'Evidence', 'Actions'].map((heading) => <th key={heading} scope="col" className="px-4 py-3">{heading}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {list.map((incident) => <tr key={incident.id}>
                    <td className="whitespace-nowrap px-4 py-4 text-sm text-slate-700 dark:text-slate-300">{getRelativeTime(incident.incident_time)}</td>
                    <td className="max-w-64 px-4 py-4"><p className="truncate font-semibold text-slate-950 dark:text-white">{incident.category_name}</p><p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{incident.description ?? 'No description supplied.'}</p></td>
                    <td className="px-4 py-4"><Badge variant={severityVariant[incident.severity] ?? 'default'}>{incident.severity}</Badge></td>
                    <td className="px-4 py-4"><Badge variant={statusVariant[incident.status] ?? 'default'}>{incident.status}</Badge></td>
                    <td className="px-4 py-4"><p className="text-sm text-slate-900 dark:text-slate-100">{incident.polling_unit?.name ?? 'Polling unit unavailable'}</p><p className="text-xs text-slate-600 dark:text-slate-400">{incident.polling_unit?.ward ?? 'Ward unavailable'} · {incident.polling_unit?.lga ?? 'LGA unavailable'}</p></td>
                    <td className="px-4 py-4 text-sm text-slate-700 dark:text-slate-300">{incident.reporter?.name ?? 'Observer unavailable'}</td>
                    <td className="px-4 py-4 text-sm text-slate-700 dark:text-slate-300">{incident.media?.length ?? 0} file(s)</td>
                    <td className="px-4 py-4"><button type="button" onClick={() => setSearchParams({ incident: incident.id })} className="min-h-10 whitespace-nowrap rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">View details</button></td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      {selectedIncidentId && <IncidentDetails id={selectedIncidentId} onClose={closeDetails} />}
    </AdminLayout>
  );
};

const IncidentDetails: React.FC<{ id: string; onClose: () => void }> = ({ id, onClose }) => {
  const detail = useQuery({
    queryKey: ['admin', 'incident-detail', id],
    queryFn: () => incidentsAPI.show(id),
    retry: false,
  });
  const incident = detail.data?.data;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="incident-details-title" className="ml-auto flex h-full w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">Incident report</p>
            <h2 id="incident-details-title" className="mt-1 text-xl font-bold text-slate-950 dark:text-white">{incident?.category_name ?? 'Incident details'}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close incident details" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><X size={19} /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {detail.isLoading && <p role="status" className="py-8 text-center text-sm text-slate-600 dark:text-slate-400">Loading incident details…</p>}
          {detail.isError && (
            <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-100">
              <p className="font-semibold">Incident details could not be loaded.</p>
              <p className="mt-1">The incident may be outside your authorized scope or temporarily unavailable.</p>
              <button type="button" onClick={() => void detail.refetch()} className="mt-3 min-h-10 rounded-lg border border-rose-300 px-3 font-semibold dark:border-rose-800">Retry</button>
            </div>
          )}
          {incident && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={severityVariant[incident.severity] ?? 'default'}>{incident.severity}</Badge>
                <Badge variant={statusVariant[incident.status] ?? 'default'}>{incident.status}</Badge>
                <span className="text-xs text-slate-600 dark:text-slate-400">Reference {incident.id}</span>
              </div>
              <DetailSection title="Report">
                <DetailRow label="Category" value={incident.category_name} />
                <DetailRow label="Description" value={incident.description ?? 'No description supplied.'} />
                <DetailRow label="Reported at" value={formatDateTime(incident.incident_time)} />
                <DetailRow label="Record created" value={formatDateTime(incident.created_at)} />
                <DetailRow label="Sync status" value={incident.sync_status ?? 'Not provided'} />
              </DetailSection>
              <DetailSection title="Polling unit & observer">
                <DetailRow label="Polling unit" value={incident.polling_unit?.name ?? 'Not provided'} />
                <DetailRow label="Official code" value={incident.polling_unit?.pu_code ?? 'Not provided'} />
                <DetailRow label="Ward / LGA" value={`${incident.polling_unit?.ward ?? 'Not provided'} / ${incident.polling_unit?.lga ?? 'Not provided'}`} />
                <DetailRow label="State" value={incident.polling_unit?.state ?? 'Not provided'} />
                <DetailRow label="Observer" value={incident.reporter?.name ?? 'Not provided'} />
                <DetailRow label="Observer ID" value={incident.reporter?.id ?? 'Not provided'} />
              </DetailSection>
              <DetailSection title="Incident location">
                {incident.latitude !== null && incident.latitude !== undefined && incident.longitude !== null && incident.longitude !== undefined ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2 text-sm text-slate-800 dark:text-slate-200">
                      <MapPin size={16} className="mt-0.5 shrink-0 text-blue-700 dark:text-blue-300" aria-hidden="true" />
                      <span className="font-mono">{Number(incident.latitude).toFixed(6)}, {Number(incident.longitude).toFixed(6)}</span>
                    </div>
                    <a href={`https://www.openstreetmap.org/?mlat=${incident.latitude}&mlon=${incident.longitude}#map=17/${incident.latitude}/${incident.longitude}`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1 self-start text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">
                      Open map <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                  </div>
                ) : <p className="text-sm text-slate-600 dark:text-slate-400">No incident coordinates were supplied.</p>}
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">GPS accuracy and distance from the approved polling-unit location are not included in the incident response.</p>
              </DetailSection>
              <DetailSection title={`Evidence (${incident.media?.length ?? 0})`}>
                {incident.media?.length ? (
                  <div className="space-y-3">
                    {incident.media.map((media) => <IncidentEvidence key={media.id} media={media} category={incident.category_name} />)}
                  </div>
                ) : <p className="text-sm text-slate-600 dark:text-slate-400">No evidence files are attached to this report.</p>}
              </DetailSection>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

const IncidentEvidence: React.FC<{ media: NonNullable<AdminIncident['media']>[number]; category: string }> = ({ media, category }) => {
  const evidence = useQuery({
    queryKey: ['admin', 'incident-evidence', media.id],
    queryFn: () => api.get<Blob>(media.url, { responseType: 'blob' }),
    retry: false,
  });
  const url = useMemo(() => evidence.data ? URL.createObjectURL(evidence.data) : null, [evidence.data]);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  return (
    <article className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold capitalize text-slate-900 dark:text-slate-100">{media.media_type} evidence</p>
        <p className="text-xs text-slate-500">{media.created_at ? formatDateTime(media.created_at) : 'Time unavailable'}</p>
      </div>
      {evidence.isLoading && <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Loading protected evidence…</p>}
      {evidence.isError && <div role="alert" className="text-sm text-rose-800 dark:text-rose-200">Evidence could not be loaded. <button type="button" onClick={() => void evidence.refetch()} className="font-semibold underline">Retry</button></div>}
      {url && media.media_type === 'image' && <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={`${category} evidence`} className="max-h-[28rem] w-full rounded-lg bg-slate-100 object-contain dark:bg-slate-900" /></a>}
      {url && media.media_type === 'audio' && <audio controls preload="none" className="w-full" aria-label={`Audio evidence for ${category}`}><source src={url} type={media.mime_type} /></audio>}
      {url && media.media_type === 'video' && <video controls preload="none" className="max-h-[32rem] w-full rounded-lg bg-black" aria-label={`Video evidence for ${category}`}><source src={url} type={media.mime_type} /></video>}
    </article>
  );
};

const DetailSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
    <h3 className="mb-3 text-sm font-bold text-slate-950 dark:text-white">{title}</h3>
    <dl className="space-y-3">{children}</dl>
  </section>
);

const DetailRow: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-4">
    <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</dt>
    <dd className="break-words text-sm text-slate-900 dark:text-slate-100">{value}</dd>
  </div>
);

export default IncidentsPage;
