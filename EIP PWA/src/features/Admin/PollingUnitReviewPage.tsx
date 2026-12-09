import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ExternalLink,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Camera,
  Search,
  Layers,
  Loader2,
  Clock,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import AdminLayout from '../../components/Layout/AdminLayout';
import { Alert, Badge, Button } from '../../components/UI';
import { formatDateTime, getRelativeTime } from '../../utils/formatting';
import { observerAssignmentsAPI, usersAPI, type AdminUser } from './api';
import api from '../../api';
import {
  geographyAPI,
  pollingUnitSubmissionsAPI,
  type GeoPollingUnit,
  type PollingUnitSubmission,
  type SubmissionStatus,
} from '../PollingUnits/api';

const CONFLICT_DISTANCE_M = 200;

const SUBMISSION_TABS: { id: SubmissionStatus; label: string }[] = [
  { id: 'pending', label: 'Pending Review' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

const statusVariant: Record<SubmissionStatus, 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

interface ApiErrorData {
  errors?: Record<string, string[]>;
  message?: string;
}

const extractError = (err: unknown): string => {
  const data = axios.isAxiosError<ApiErrorData>(err) ? err.response?.data : undefined;
  if (data?.errors) {
    const first = Object.values(data.errors)[0];
    if (first?.[0]) return first[0];
  }
  return data?.message ?? (err instanceof Error ? err.message : 'Action failed. Try again.');
};

const mapLink = (lat: number, lng: number) =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;

const satelliteMapLink = (lat: number, lng: number) =>
  `https://maps.google.com/?q=${lat},${lng}&t=k`;

const normalizeApiPath = (url: string): string => {
  const apiIndex = url.indexOf('/api/v1');
  if (apiIndex !== -1) return url.slice(apiIndex + '/api/v1'.length);
  return url;
};

const EvidencePhoto: React.FC<{ url: string; label: string; className?: string; fallbackClassName?: string }> = ({
  url,
  label,
  className = 'h-40 w-full rounded-lg object-cover border border-slate-700/50 group-hover:border-blue-500/50 transition-colors',
  fallbackClassName = 'h-24',
}) => {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    pollingUnitSubmissionsAPI
      .photoBlob(normalizeApiPath(url))
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  if (failed) {
    return (
      <div className={`flex ${fallbackClassName} items-center justify-center rounded-lg border border-slate-700/50 text-[10px] text-slate-500 bg-slate-900/40 text-center px-1`}>
        No photo
      </div>
    );
  }
  if (!src) {
    return <div className={`${fallbackClassName} animate-pulse rounded-lg bg-slate-800/60`} aria-label={`Loading ${label}`} />;
  }
  return (
    <a href={src} target="_blank" rel="noreferrer" className="block group w-full h-full" aria-label={`Open ${label} full size`}>
      <img
        src={src}
        alt={label}
        className={className}
      />
    </a>
  );
};

interface AssignmentModalProps {
  pu: GeoPollingUnit;
  onClose: () => void;
  onSuccess: () => void;
}

const AssignmentModal: React.FC<AssignmentModalProps> = ({ pu, onClose, onSuccess }) => {
  const [observerSearch, setObserverSearch] = useState('');
  const [observerId, setObserverId] = useState('');
  const [scheduleId, setScheduleId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const observersQuery = useQuery({
    queryKey: ['polling-unit-assignment-observers', observerSearch],
    queryFn: () => usersAPI.list({
      role: 'observer',
      status: 'active',
      search: observerSearch.trim() || undefined,
      limit: 100,
    }),
  });
  const schedulesQuery = useQuery({
    queryKey: ['polling-unit-assignment-schedules'],
    queryFn: async () =>
      (await api.get<{ data: { id: number; title?: string; election_name: string; starts_at: string }[] }>('/elections/upcoming', {
        params: { assignable: 1 },
      })).data ?? [],
  });
  const schedules = schedulesQuery.data ?? [];

  const mutation = useMutation({
    mutationFn: () => observerAssignmentsAPI.create({
      user_id: Number(observerId),
      polling_unit_id: pu.id,
      election_schedule_id: Number(scheduleId),
    }),
    onSuccess: () => {
      onSuccess();
      onClose();
    },
    onError: (err) => setError(extractError(err)),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]">
      <div className="w-full max-w-xl rounded-2xl border border-slate-700/60 bg-slate-900 p-6 shadow-2xl flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                {pu.pu_code}
              </span>
              <span className="text-xs text-slate-400">{pu.lga_name} · {pu.ward_name}</span>
            </div>
            <h3 className="text-lg font-bold text-white mt-1">Assign Field Observer</h3>
            <p className="mt-1 text-xs text-slate-400">
              The observer will capture GPS coordinates and photo evidence at the polling unit.
            </p>
          </div>
          <button
            onClick={onClose}
            type="button"
            aria-label="Close assignment dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {error && <Alert variant="error" title="Assignment failed">{error}</Alert>}

        <form className="flex flex-col gap-4" onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          mutation.mutate();
        }}>
          <div>
            <label htmlFor="assignment-observer-search" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Observer
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="assignment-observer-search"
                type="search"
                value={observerSearch}
                onChange={(e) => setObserverSearch(e.target.value)}
                placeholder="Search by observer name or email"
                className="flex-1 min-w-0 rounded-xl border border-slate-700/60 bg-slate-800/50 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              <select
                id="assignment-observer"
                aria-label="Observer"
                required
                value={observerId}
                onChange={(event) => setObserverId(event.target.value)}
                disabled={observersQuery.isLoading || (observersQuery.data?.data.length ?? 0) === 0}
                className="flex-1 min-w-0 rounded-xl border border-slate-700/60 bg-slate-800/50 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 disabled:opacity-50"
              >
                <option value="">Select an observer</option>
                {(observersQuery.data?.data ?? []).map((observer: AdminUser) => (
                  <option key={observer.id} value={observer.id}>{observer.name} · {observer.email}</option>
                ))}
              </select>
            </div>
            {observersQuery.isLoading && <p className="mt-2 text-xs text-slate-400">Loading observers…</p>}
            {!observersQuery.isLoading && observersQuery.isSuccess && observersQuery.data.data.length === 0 && (
              <p className="mt-2 text-xs text-amber-300">No active observers match this search in your administrative scope.</p>
            )}
            {observersQuery.isError && <p className="mt-2 text-xs text-red-300">Could not load observers. Please retry.</p>}
          </div>

          <div>
            <label htmlFor="assignment-election-schedule" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Registered election
            </label>
            <select id="assignment-election-schedule" required value={scheduleId} onChange={(event) => setScheduleId(event.target.value)} disabled={schedulesQuery.isLoading || schedules.length === 0} className="w-full rounded-xl border border-slate-700/60 bg-slate-800/50 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:opacity-50">
              <option value="">{schedulesQuery.isLoading ? 'Loading registered elections…' : 'Select a registered election'}</option>
              {schedules.map((schedule) => <option key={schedule.id} value={schedule.id}>{(schedule.title || schedule.election_name)} · {new Date(schedule.starts_at).toLocaleDateString()}</option>)}
            </select>
            {schedulesQuery.isError && <p className="mt-2 text-xs text-red-300">Could not load registered elections. Please retry.</p>}
            {!schedulesQuery.isLoading && !schedulesQuery.isError && schedules.length === 0 && (
              <p className="mt-2 text-xs text-amber-300">
                No active election is set for your state by the Super Admin yet. Observer assignment requires an active state election schedule.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!observerId || !scheduleId || mutation.isPending || observersQuery.isError || schedulesQuery.isError}
              isLoading={mutation.isPending}
              className="flex items-center gap-2"
            >
              <CheckCircle2 size={16} />
              Assign Observer
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── Submission Card (Reviewing field observer captures) ──────────────────────
const SubmissionCard: React.FC<{ submission: PollingUnitSubmission }> = ({ submission: s }) => {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'idle' | 'approve' | 'reject'>('idle');
  const [puCode, setPuCode] = useState('');
  const [name, setName] = useState('');
  const [approveNote, setApproveNote] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const isNew = s.submission_type === 'new_polling_unit';
  const title = isNew ? s.proposed_name : s.polling_unit?.name;
  const lgaLabel = s.polling_unit?.lga_name ?? s.ward?.lga_name ?? 'State LGA';
  const wardLabel = s.polling_unit?.ward_name ?? s.ward?.name ?? 'Ward';
  const distance = s.distance_from_existing_m;
  const conflict = distance !== null && distance > CONFLICT_DISTANCE_M;
  const distanceVariant = distance === null
    ? 'warning'
    : distance <= 50 ? 'success' : distance <= CONFLICT_DISTANCE_M ? 'warning' : 'danger';
  const distanceLabel = distance === null
    ? 'No coordinate baseline'
    : distance <= 50 ? 'Within 50 m (Exact Match)' : distance <= CONFLICT_DISTANCE_M ? '50–200 m drift' : 'Over 200 m (High Drift)';
  const accuracyVariant = s.accuracy_m <= 10 ? 'success' : s.accuracy_m <= 50 ? 'warning' : 'danger';
  const needsReviewAttention = distance === null || distance > 50 || s.accuracy_m > 50;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'pu-submissions'] });
    queryClient.invalidateQueries({ queryKey: ['geography', 'pu-stats'] });
    queryClient.invalidateQueries({ queryKey: ['geography', 'polling-units'] });
  };

  const approve = useMutation({
    mutationFn: () =>
      pollingUnitSubmissionsAPI.approve(s.id, {
        ...(isNew ? { pu_code: puCode.trim() } : {}),
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(approveNote.trim() ? { review_note: approveNote.trim() } : {}),
      }),
    onSuccess: refresh,
    onError: (err) => setError(extractError(err)),
  });

  const reject = useMutation({
    mutationFn: () => pollingUnitSubmissionsAPI.reject(s.id, note.trim()),
    onSuccess: refresh,
    onError: (err) => setError(extractError(err)),
  });

  const approveDisabled = isNew && !puCode.trim();
  const rejectDisabled = !note.trim();

  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col gap-4 shadow-sm hover:border-slate-700/70 transition-all">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Badge variant={statusVariant[s.status]}>{s.status}</Badge>
            <Badge variant="info">{isNew ? 'New PU Proposal' : 'Official PU GPS'}</Badge>
            {conflict && <Badge variant="danger">Location Discrepancy</Badge>}
          </div>
          <h3 className="text-lg font-bold text-white tracking-tight">{title}</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {lgaLabel} · Ward: {wardLabel}
            {s.polling_unit && ` · ${s.polling_unit.pu_code}`}
          </p>
        </div>
        <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
          {getRelativeTime(s.created_at)}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-2 border-y border-slate-800/80 text-xs text-slate-300">
        <div>
          <span className="text-slate-500 block">Submitted By</span>
          <span className="font-medium text-white">{s.submitter?.name ?? 'Observer'}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Reported GPS accuracy</span>
          <Badge variant={accuracyVariant}>
            {s.accuracy_m >= 1_000_000 ? 'Not captured' : `±${Math.round(s.accuracy_m)} m`}
          </Badge>
        </div>
        <div>
          <span className="text-slate-500 block">Observer location</span>
          <a
            href={mapLink(s.latitude, s.longitude)}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-blue-400 hover:underline flex items-center gap-1"
          >
            {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}
            <ExternalLink size={10} />
          </a>
          <a
            href={satelliteMapLink(s.latitude, s.longitude)}
            target="_blank"
            rel="noreferrer"
            className="mt-1 block text-[10px] text-blue-300 hover:text-blue-200"
          >
            Open satellite view
          </a>
          {s.polling_unit?.latitude !== null && s.polling_unit?.latitude !== undefined
            && s.polling_unit.longitude !== null && s.polling_unit.longitude !== undefined && (
              <a
                href={satelliteMapLink(s.polling_unit.latitude, s.polling_unit.longitude)}
                target="_blank"
                rel="noreferrer"
                className="mt-1 block text-[10px] text-slate-400 hover:text-blue-300"
              >
                Open baseline satellite view
              </a>
            )}
        </div>
        <div>
          <span className="text-slate-500 block">Captured At</span>
          <span className="font-medium text-white">{formatDateTime(s.captured_at)}</span>
        </div>
      </div>

      <div className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
        distanceVariant === 'success'
          ? 'border-emerald-700/40 bg-emerald-950/20'
          : distanceVariant === 'warning'
            ? 'border-amber-700/50 bg-amber-950/25'
            : 'border-red-700/50 bg-red-950/30'
      }`}>
        <div className="flex items-center gap-2 text-xs">
          <MapPin size={15} className={
            distanceVariant === 'success' ? 'text-emerald-400' : distanceVariant === 'warning' ? 'text-amber-300' : 'text-red-400'
          } />
          <span className="font-semibold text-slate-200">Distance from registered coordinates</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`font-mono text-sm font-bold ${
            distanceVariant === 'success' ? 'text-emerald-300' : distanceVariant === 'warning' ? 'text-amber-200' : 'text-red-300'
          }`}>
            {distance === null ? 'Not available' : `${Math.round(distance)} m`}
          </span>
          <Badge variant={distanceVariant}>{distanceLabel}</Badge>
        </div>
      </div>

      {s.photos && s.photos.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {s.photos.map((photo, index) => (
            <EvidencePhoto key={photo.id} url={photo.url} label={`Evidence photo ${index + 1}`} />
          ))}
        </div>
      )}

      {(!s.photos || s.photos.length === 0) && (
        <div className="flex items-start gap-2 rounded-xl border border-red-700/50 bg-red-950/30 p-3 text-xs text-red-200">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <span>No verification photo was attached. Confirm the location using other evidence before deciding.</span>
        </div>
      )}

      {needsReviewAttention && (
        <div className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
          distance !== null && distance > CONFLICT_DISTANCE_M || s.accuracy_m > 50
            ? 'border-red-700/50 bg-red-950/30 text-red-200'
            : 'border-amber-700/50 bg-amber-950/30 text-amber-200'
        }`}>
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <div className="space-y-1">
            {distance === null
              ? <p>No registered coordinate baseline is available; distance cannot be calculated.</p>
              : distance > CONFLICT_DISTANCE_M
                ? <p>HIGH LOCATION DISCREPANCY: submitted point is {Math.round(distance)} m from the registered coordinates.</p>
                : distance > 50
                  ? <p>LOCATION DRIFT: submitted point is {Math.round(distance)} m from the registered coordinates.</p>
                  : null}
            {s.accuracy_m >= 1_000_000
              ? <p>GPS ACCURACY UNAVAILABLE: coordinates were selected manually or on the map.</p>
              : s.accuracy_m > 50
                ? <p>LOW GPS PRECISION: device reports ±{Math.round(s.accuracy_m)} m accuracy. Treat this point as uncertain.</p>
                : null}
            <p className="font-semibold">These are review warnings, not automatic rejection rules. The state admin makes the final decision.</p>
          </div>
        </div>
      )}

      {s.status === 'rejected' && s.review_note && (
        <p className="text-xs text-red-300 bg-red-950/20 border border-red-800/30 rounded-xl p-2.5">
          <strong className="text-red-400">Rejected reason:</strong> {s.review_note}
        </p>
      )}

      {s.status === 'approved' && s.review_note && (
        <p className="text-xs text-emerald-300 bg-emerald-950/20 border border-emerald-800/30 rounded-xl p-2.5">
          <strong className="text-emerald-400">Admin approval note:</strong> {s.review_note}
        </p>
      )}

      {s.status === 'pending' && mode === 'idle' && (
        <div className="flex items-center gap-3 pt-1">
          <Button variant="success" onClick={() => setMode('approve')} className="text-xs py-2 px-4">
            {needsReviewAttention ? 'Review & Override Approve' : 'Approve & Register'}
          </Button>
          <Button variant="danger" onClick={() => setMode('reject')} className="text-xs py-2 px-4">
            Reject
          </Button>
        </div>
      )}

      {s.status === 'pending' && mode === 'approve' && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-700/50 bg-slate-900/80 p-3.5">
          {isNew && (
            <input
              value={puCode}
              onChange={(e) => setPuCode(e.target.value)}
              placeholder="Official pu_code (required)"
              maxLength={50}
              className="rounded-xl border border-slate-700/50 bg-slate-950/70 py-2.5 px-3.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          )}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isNew ? `Official name (defaults to "${s.proposed_name}")` : 'Name override (optional)'}
            maxLength={255}
            className="rounded-xl border border-slate-700/50 bg-slate-950/70 py-2.5 px-3.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <input
            value={approveNote}
            onChange={(e) => setApproveNote(e.target.value)}
            placeholder={needsReviewAttention ? 'Admin override note (optional — e.g. Confirmed via school signpost photo)' : 'Verification note (optional)'}
            maxLength={500}
            className="rounded-xl border border-slate-700/50 bg-slate-950/70 py-2.5 px-3.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <div className="flex gap-2">
            <Button
              variant="success"
              onClick={() => approve.mutate()}
              disabled={approveDisabled || approve.isPending}
              isLoading={approve.isPending}
              className="text-xs py-2"
            >
              {needsReviewAttention ? 'Override Warning & Confirm Database' : 'Confirm & Update Database'}
            </Button>
            <Button variant="ghost" onClick={() => { setMode('idle'); setError(null); }} className="text-xs py-2">
              Cancel
            </Button>
          </div>
        </div>
      )}

      {s.status === 'pending' && mode === 'reject' && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-700/50 bg-slate-900/80 p-3.5">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason for rejection (sent to observer's inbox)"
            maxLength={500}
            rows={2}
            className="rounded-xl border border-slate-700/50 bg-slate-950/70 py-2.5 px-3.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <div className="flex gap-2">
            <Button
              variant="danger"
              onClick={() => reject.mutate()}
              disabled={rejectDisabled || reject.isPending}
              isLoading={reject.isPending}
              className="text-xs py-2"
            >
              Confirm Rejection
            </Button>
            <Button variant="ghost" onClick={() => { setMode('idle'); setError(null); }} className="text-xs py-2">
              Cancel
            </Button>
          </div>
        </div>
      )}

      {error && <Alert variant="error" title="Action failed">{error}</Alert>}
    </article>
  );
};

// ── Main Page Component ──────────────────────────────────────────────────────
interface PollingUnitReviewPageProps {
  initialTab?: 'registry' | 'submissions';
  submissionsOnly?: boolean;
}

export const PollingUnitReviewPage: React.FC<PollingUnitReviewPageProps> = ({
  initialTab = 'registry',
  submissionsOnly = false,
}) => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'registry' | 'submissions'>(initialTab);

  // Registry filter state
  const [selectedLga, setSelectedLga] = useState<number | undefined>(undefined);
  const [selectedWard, setSelectedWard] = useState<number | undefined>(undefined);
  const [regStatus, setRegStatus] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [assigningPu, setAssigningPu] = useState<GeoPollingUnit | null>(null);
  const [assignmentNotice, setAssignmentNotice] = useState(false);

  // Submissions filter state
  const [subStatus, setSubStatus] = useState<SubmissionStatus>('pending');

  // Stats query
  const statsQuery = useQuery({
    queryKey: ['geography', 'pu-stats'],
    queryFn: () => geographyAPI.stats(),
  });
  const stats = statsQuery.data;

  // LGAs and Wards queries
  const lgasQuery = useQuery({
    queryKey: ['geography', 'lgas'],
    queryFn: () => geographyAPI.lgas(),
  });
  const lgas = lgasQuery.data ?? [];

  const wardsQuery = useQuery({
    queryKey: ['geography', 'wards', selectedLga],
    queryFn: () => geographyAPI.wards(selectedLga),
  });
  const wards = wardsQuery.data ?? [];

  // Polling units list query
  const puQuery = useQuery({
    queryKey: ['geography', 'polling-units', { lga_id: selectedLga, ward_id: selectedWard, is_registered: regStatus, search, page }],
    queryFn: () =>
      geographyAPI.pollingUnits({
        lga_id: selectedLga,
        ward_id: selectedWard,
        is_registered: regStatus !== 'all' ? regStatus : undefined,
        search: search.trim() || undefined,
        page,
        per_page: 20,
      }),
    enabled: activeTab === 'registry',
  });

  // Submissions list query
  const submissionsQuery = useQuery({
    queryKey: ['admin', 'pu-submissions', subStatus],
    queryFn: () => pollingUnitSubmissionsAPI.list(subStatus),
    enabled: activeTab === 'submissions',
    refetchInterval: 60_000,
  });

  const puList = puQuery.data?.data ?? [];
  const meta = puQuery.data?.meta;
  const submissionsList = submissionsQuery.data?.data ?? [];

  return (
    <AdminLayout>
      <div className="max-w-6xl mx-auto space-y-6 pb-12 animate-[eipFadeUp_0.4s_ease-out_both]">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-full border border-blue-500/20">
                State Administration
              </span>
              <span className="text-xs text-slate-500 font-medium">
                {submissionsOnly ? 'Observer-submitted location evidence' : 'INEC Master Hierarchy'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
              {submissionsOnly ? 'Location Reviews' : 'Polling Unit Intelligence'}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              {submissionsOnly
                ? 'Review submitted coordinates and photo evidence, then record an approval or rejection.'
                : 'Assign observers to polling units, then review their on-site GPS and photo evidence before approving a location.'}
            </p>
          </div>
        </div>

        {assignmentNotice && (
          <Alert variant="success" title="Observer assigned">
            Assignment saved. The observer was notified and can now submit GPS and photo evidence from the field.
          </Alert>
        )}

        {submissionsOnly ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Pending location reviews</p>
            <p className="mt-1 text-2xl font-semibold text-slate-950 dark:text-white">
              {stats?.pending_submissions !== undefined ? stats.pending_submissions.toLocaleString() : '—'}
            </p>
            {statsQuery.isError && (
              <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
                Queue summary is unavailable. The submission list below can still be checked.
              </p>
            )}
          </div>
        ) : (
        /* Existing registry summary remains available on the combined polling-unit page. */
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Polling Units</span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl sm:text-3xl font-black text-white">
                {stats?.total !== undefined ? stats.total.toLocaleString() : '—'}
              </span>
              <Layers size={18} className="text-slate-500" />
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-900/40 bg-emerald-950/20 p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Registered & Verified</span>
              {stats?.registered_pct !== undefined && (
                <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/20 px-1.5 py-0.5 rounded">
                  {stats.registered_pct}%
                </span>
              )}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl sm:text-3xl font-black text-emerald-400">
                {stats?.registered !== undefined ? stats.registered.toLocaleString() : '...'}
              </span>
              <CheckCircle2 size={18} className="text-emerald-500" />
            </div>
          </div>

          <div className="rounded-2xl border border-amber-900/40 bg-amber-950/20 p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">Unregistered</span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl sm:text-3xl font-black text-amber-400">
                {stats?.unregistered !== undefined ? stats.unregistered.toLocaleString() : '...'}
              </span>
              <AlertCircle size={18} className="text-amber-500" />
            </div>
          </div>

          <div className="rounded-2xl border border-blue-900/40 bg-blue-950/20 p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider">Observer Queue</span>
              {stats && stats.pending_submissions > 0 && (
                <span className="text-[10px] font-bold text-blue-300 bg-blue-500/20 px-1.5 py-0.5 rounded animate-pulse">
                  Action Needed
                </span>
              )}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl sm:text-3xl font-black text-blue-400">
                {stats?.pending_submissions !== undefined ? stats.pending_submissions : '—'}
              </span>
              <Clock size={18} className="text-blue-500" />
            </div>
          </div>
        </div>
        )}

        {/* Master Navigation Switcher */}
        {!submissionsOnly && <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
          <button
            onClick={() => setActiveTab('registry')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all ${
              activeTab === 'registry'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Layers size={16} />
            Official Database Registry
          </button>
          <button
            onClick={() => setActiveTab('submissions')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all relative ${
              activeTab === 'submissions'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Camera size={16} />
            Field Submissions
            {stats && stats.pending_submissions > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-[10px] font-black rounded-full bg-amber-500 text-slate-950">
                {stats.pending_submissions}
              </span>
            )}
          </button>
        </div>}

        {/* ── TAB 1: OFFICIAL DATABASE REGISTRY ───────────────────────────── */}
        {activeTab === 'registry' && (
          <div className="space-y-4">
            {/* Filter & Search Bar */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* LGA Selector */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Local Govt (LGA)
                </label>
                <select
                  value={selectedLga ?? ''}
                  onChange={(e) => {
                    const val = e.target.value ? Number(e.target.value) : undefined;
                    setSelectedLga(val);
                    setSelectedWard(undefined);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-700/60 bg-slate-800/60 py-2 px-3 text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">All LGAs</option>
                  {lgas.map((lga) => (
                    <option key={lga.id} value={lga.id}>{lga.name}</option>
                  ))}
                </select>
              </div>

              {/* Ward Selector */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Ward
                </label>
                <select
                  value={selectedWard ?? ''}
                  onChange={(e) => {
                    setSelectedWard(e.target.value ? Number(e.target.value) : undefined);
                    setPage(1);
                  }}
                  disabled={!selectedLga && wards.length === 0}
                  className="w-full rounded-xl border border-slate-700/60 bg-slate-800/60 py-2 px-3 text-xs text-white focus:outline-none focus:border-blue-500 disabled:opacity-50"
                >
                  <option value="">All Wards</option>
                  {wards.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Registration Status
                </label>
                <select
                  value={regStatus}
                  onChange={(e) => {
                    setRegStatus(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-700/60 bg-slate-800/60 py-2 px-3 text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="all">All Polling Units</option>
                  <option value="1">Registered & Verified Only</option>
                  <option value="0">Unregistered Only</option>
                </select>
              </div>

              {/* Search */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Search Name or Code
                </label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-3 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="e.g. S20-L381 or School"
                    className="w-full rounded-xl border border-slate-700/60 bg-slate-800/60 pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Results Table / Cards */}
            {puQuery.isLoading && (
              <div className="flex flex-col items-center justify-center p-12 text-slate-400">
                <Loader2 size={28} className="animate-spin text-blue-500 mb-2" />
                <span className="text-sm">Querying polling units from database...</span>
              </div>
            )}

            {puQuery.isError && (
              <Alert variant="error" title="Failed to load polling units">
                {extractError(puQuery.error)}
              </Alert>
            )}

            {!puQuery.isLoading && puList.length === 0 && (
              <div className="text-center py-12 rounded-2xl border border-slate-800/60 bg-slate-900/30 p-8">
                <Layers size={36} className="mx-auto text-slate-600 mb-3" />
                <h4 className="text-base font-bold text-white">No Polling Units Found</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  No records match your selected LGA, Ward, or search term in this state. Try adjusting your filters.
                </p>
              </div>
            )}

            {!puQuery.isLoading && puList.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {puList.map((pu) => {
                  const hasCoords = pu.latitude !== null && pu.longitude !== null;
                  return (
                    <div
                      key={pu.id}
                      className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col justify-between gap-3 hover:border-slate-700 transition-all shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-800 text-blue-400 border border-slate-700">
                              {pu.pu_code}
                            </span>
                            {pu.is_registered ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                <CheckCircle2 size={11} /> Verified
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                                <AlertCircle size={11} /> Unregistered
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-bold text-white truncate capitalize" title={pu.name}>
                            {pu.name.replace(/-/g, ' ')}
                          </h4>
                          <p className="text-xs text-slate-400 mt-0.5 truncate">
                            {pu.lga_name} · Ward: {pu.ward_name}
                          </p>
                        </div>

                        {pu.image_url && (
                          <div className="w-14 h-14 rounded-xl overflow-hidden border border-slate-700 shrink-0">
                            <EvidencePhoto
                              url={pu.image_url}
                              label={`Registered photo for ${pu.name}`}
                              className="w-14 h-14 object-cover"
                              fallbackClassName="w-14 h-14"
                            />
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                        <div className="text-slate-400">
                          {hasCoords ? (
                            <a
                              href={mapLink(pu.latitude!, pu.longitude!)}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-blue-400 hover:underline flex items-center gap-1"
                            >
                              <MapPin size={12} />
                              {pu.latitude!.toFixed(4)}, {pu.longitude!.toFixed(4)}
                              <ExternalLink size={10} />
                            </a>
                          ) : (
                            <span className="text-slate-500 italic">No GPS coordinates</span>
                          )}
                        </div>

                        <Button
                          variant="primary"
                          onClick={() => {
                            setAssignmentNotice(false);
                            setAssigningPu(pu);
                          }}
                          className="text-xs py-1.5 px-3"
                        >
                          Assign Observer
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Controls */}
            {meta && meta.last_page > 1 && (
              <div className="flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400">
                <span>
                  Showing page <strong className="text-white">{meta.current_page}</strong> of{' '}
                  <strong className="text-white">{meta.last_page}</strong> ({meta.total.toLocaleString()} total)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={meta.current_page <= 1}
                    className="p-2 text-xs"
                  >
                    <ChevronLeft size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                    disabled={meta.current_page >= meta.last_page}
                    className="p-2 text-xs"
                  >
                    <ChevronRight size={16} />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── TAB 2: OBSERVER FIELD SUBMISSIONS ───────────────────────────── */}
        {activeTab === 'submissions' && (
          <div className="space-y-4">
            <div className="flex gap-2">
              {SUBMISSION_TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSubStatus(t.id)}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                    subStatus === t.id
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'bg-slate-900/60 text-slate-400 border border-slate-800 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {submissionsQuery.isLoading && (
              <div className="flex items-center justify-center p-12 text-slate-400">
                <Loader2 size={24} className="animate-spin text-blue-500 mr-2" />
                <span>Loading submissions...</span>
              </div>
            )}

            {submissionsQuery.isError && (
              <Alert variant="error" title="Failed to load field submissions">
                {extractError(submissionsQuery.error)}
              </Alert>
            )}

            {!submissionsQuery.isLoading && submissionsList.length === 0 && (
              <div className="text-center py-12 rounded-2xl border border-slate-800/60 bg-slate-900/30 p-8">
                <CheckCircle2 size={36} className="mx-auto text-slate-600 mb-3" />
                <h4 className="text-base font-bold text-white">No {subStatus} submissions</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  When field observers capture locations and photos with their devices, their pending submissions will appear here for verification.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-4">
              {submissionsList.map((s) => (
                <SubmissionCard key={s.id} submission={s} />
              ))}
            </div>
          </div>
        )}

        {assigningPu && (
          <AssignmentModal
            pu={assigningPu}
            onClose={() => setAssigningPu(null)}
            onSuccess={() => {
              setAssignmentNotice(true);
              queryClient.invalidateQueries({ queryKey: ['assignments'] });
              queryClient.invalidateQueries({ queryKey: ['geography', 'pu-stats'] });
              queryClient.invalidateQueries({ queryKey: ['geography', 'polling-units'] });
            }}
          />
        )}
      </div>
    </AdminLayout>
  );
};

export default PollingUnitReviewPage;
