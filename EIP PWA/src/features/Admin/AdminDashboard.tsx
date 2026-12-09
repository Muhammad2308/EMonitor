import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, ClipboardCheck, ClipboardList, Map, MapPinned, RefreshCw, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/Layout/AdminLayout';
import { useAuthStore } from '../../store/useAuthStore';
import { getRelativeTime } from '../../utils/formatting';
import { incidentsAPI, observerAssignmentsAPI } from './api';
import { pollingUnitSubmissionsAPI } from '../PollingUnits/api';

const severityStyles: Record<string, string> = {
  critical: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200',
  high: 'border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-200',
  medium: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200',
  low: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
};

const formatSeverity = (severity: string) => severity.charAt(0).toUpperCase() + severity.slice(1);

const quickLinks = [
  {
    href: '/admin/incidents',
    label: 'Incidents',
    description: 'Review and follow up on reports in your scope.',
    icon: AlertTriangle,
  },
  {
    href: '/admin/assignments',
    label: 'Assignments',
    description: 'Assign observers and review assignment history in your scope.',
    icon: ClipboardList,
  },
  {
    href: '/admin/users',
    label: 'Observers',
    description: 'View observer accounts and field teams.',
    icon: Users,
  },
  {
    href: '/admin/polling-units',
    label: 'Polling units',
    description: 'Open the registry and submitted location evidence.',
    icon: MapPinned,
  },
  {
    href: '/admin/polling-unit-submissions',
    label: 'Location reviews',
    description: 'Review observer GPS submissions and photo evidence.',
    icon: ClipboardCheck,
  },
  {
    href: '/admin/map',
    label: 'Live map',
    description: 'View available field and polling-unit map data.',
    icon: Map,
  },
];

export const AdminDashboard: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const incidents = useQuery({
    queryKey: ['admin', 'dashboard', 'open-incidents'],
    queryFn: () => incidentsAPI.list({ status: 'open', limit: 6 }),
    refetchInterval: 60_000,
  });
  const submissions = useQuery({
    queryKey: ['admin', 'dashboard', 'pending-location-reviews'],
    queryFn: () => pollingUnitSubmissionsAPI.list('pending'),
    refetchInterval: 60_000,
  });
  const assignments = useQuery({
    queryKey: ['admin', 'dashboard', 'assignment-count'],
    queryFn: () => observerAssignmentsAPI.list({ limit: 1 }),
    refetchInterval: 60_000,
  });

  const role = user?.role ?? user?.role_type;
  const roleLabel = role === 'state_master_admin'
    ? 'State master administrator'
    : role === 'state_admin'
      ? 'State administrator'
      : 'Administrator';

  return (
    <AdminLayout>
      <div className="mx-auto flex max-w-7xl flex-col gap-7">
        <section className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">{roleLabel}</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">Election operations</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {user?.state_name
                ? `Review field activity and reports for ${user.state_name}.`
                : 'Review field activity and reports available within your administrative scope.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void incidents.refetch();
              void submissions.refetch();
              void assignments.refetch();
            }}
            disabled={incidents.isFetching || submissions.isFetching || assignments.isFetching}
            className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 sm:self-auto"
          >
            <RefreshCw size={16} aria-hidden="true" className={incidents.isFetching || submissions.isFetching || assignments.isFetching ? 'animate-spin' : ''} />
            Refresh
          </button>
        </section>

        <section aria-labelledby="attention-heading">
          <div className="mb-3">
            <h2 id="attention-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">Needs your attention</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Counts are shown only when the corresponding scoped API request succeeds.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <AttentionCard
              href="/admin/incidents"
              label="Open incident reports"
              count={incidents.data?.meta?.total}
              loading={incidents.isLoading}
              failed={incidents.isError}
              icon={AlertTriangle}
            />
            <AttentionCard
              href="/admin/polling-unit-submissions"
              label="Location submissions awaiting review"
              count={submissions.data?.data.length}
              loading={submissions.isLoading}
              failed={submissions.isError}
              icon={ClipboardCheck}
            />
            <AttentionCard
              href="/admin/assignments"
              label="Assignment records"
              count={assignments.data?.meta?.total ?? assignments.data?.total}
              loading={assignments.isLoading}
              failed={assignments.isError}
              icon={ClipboardList}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">The assignment API does not expose observer acceptance status, so no awaiting-response count is inferred.</p>
        </section>

        <section aria-labelledby="workflows-heading">
          <div className="mb-3">
            <h2 id="workflows-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">Operations</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Shortcuts to the tools currently available to your account.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {quickLinks.map(({ href, label, description, icon: Icon }) => (
              <Link
                key={href}
                to={href}
                className="group flex min-h-32 flex-col rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-900/80"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="mt-3 flex items-center justify-between gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {label}
                  <ArrowRight size={15} className="text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
                <span className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{description}</span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="recent-incidents-heading" className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:px-5">
            <div>
              <h2 id="recent-incidents-heading" className="text-base font-semibold text-slate-900 dark:text-slate-100">Open incident queue</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Open reports returned for your authorized scope · refreshes every 60 seconds.</p>
            </div>
            <Link to="/admin/incidents" className="inline-flex min-h-10 items-center gap-1 self-start text-sm font-semibold text-blue-700 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-200 sm:self-auto">
              View all <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          {incidents.isLoading && (
            <div className="space-y-3 p-5" role="status" aria-label="Loading incident reports">
              {[0, 1, 2].map((row) => <div key={row} className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />)}
            </div>
          )}

          {incidents.isError && (
            <div className="p-5" role="alert">
              <p className="text-sm font-medium text-rose-800 dark:text-rose-200">Recent reports could not be loaded.</p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Check your connection or permissions, then retry.</p>
              <button
                type="button"
                onClick={() => void incidents.refetch()}
                className="mt-3 min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Try again
              </button>
            </div>
          )}

          {incidents.isSuccess && incidents.data.data.length === 0 && (
            <p className="px-5 py-8 text-center text-sm text-slate-600 dark:text-slate-400">
              No open incident reports are available in your scope.
            </p>
          )}

          {incidents.isSuccess && incidents.data.data.length > 0 && (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {incidents.data.data.map((incident) => (
                <li key={incident.id}>
                  <Link
                    to={`/admin/incidents?incident=${encodeURIComponent(incident.id)}`}
                    className="flex flex-col gap-2 px-4 py-4 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-700 dark:hover:bg-slate-800/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{incident.category_name}</span>
                      <span className="mt-1 block truncate text-sm text-slate-600 dark:text-slate-400">
                        {incident.polling_unit?.name ?? 'Polling unit unavailable'}
                        {incident.polling_unit?.lga ? ` · ${incident.polling_unit.lga}` : ''}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${severityStyles[incident.severity] ?? severityStyles.low}`}>
                        {formatSeverity(incident.severity)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">{getRelativeTime(incident.incident_time)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="location-review-queue" className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:px-5">
            <div>
              <h2 id="location-review-queue" className="text-base font-semibold text-slate-900 dark:text-slate-100">Location review queue</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Pending observer submissions with GPS and photo evidence.</p>
            </div>
            <Link to="/admin/polling-unit-submissions" className="inline-flex min-h-10 items-center gap-1 self-start text-sm font-semibold text-blue-700 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-200 sm:self-auto">
              Review submissions <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          {submissions.isLoading && <div role="status" className="p-5 text-sm text-slate-600 dark:text-slate-400">Loading location submissions…</div>}
          {submissions.isError && <div role="alert" className="p-5 text-sm text-rose-800 dark:text-rose-200">Location submissions could not be loaded. Retry from the review page.</div>}
          {submissions.isSuccess && submissions.data.data.length === 0 && <p className="px-5 py-8 text-center text-sm text-slate-600 dark:text-slate-400">No location submissions are awaiting review.</p>}
          {submissions.isSuccess && submissions.data.data.length > 0 && (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {submissions.data.data.slice(0, 5).map((submission) => (
                <li key={submission.id} className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{submission.polling_unit?.name ?? submission.proposed_name ?? 'Polling unit proposal'}</p>
                    <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">{submission.submitter?.name ?? 'Observer unavailable'} · {submission.polling_unit?.lga_name ?? submission.ward?.lga_name ?? 'LGA unavailable'} · {getRelativeTime(submission.created_at)}</p>
                  </div>
                  <Link to="/admin/polling-unit-submissions" className="inline-flex min-h-10 shrink-0 items-center gap-1 text-sm font-semibold text-blue-700 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-200">
                    Review <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AdminLayout>
  );
};

const AttentionCard: React.FC<{
  href: string;
  label: string;
  count?: number;
  loading: boolean;
  failed: boolean;
  icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}> = ({ href, label, count, loading, failed, icon: Icon }) => (
  <Link to={href} className="flex min-h-28 items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-blue-300 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-900/80">
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"><Icon size={19} aria-hidden="true" /></span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</span>
      <span className="mt-1 block text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
        {loading ? '…' : failed ? 'Unavailable' : count === undefined ? '—' : count}
      </span>
    </span>
    <ArrowRight size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
  </Link>
);

export default AdminDashboard;
