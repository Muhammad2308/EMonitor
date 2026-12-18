import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ExternalLink,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Camera,
  Crosshair,
  Gauge,
  ImageOff,
  ListChecks,
  Ruler,
  Search,
  Layers,
  Loader2,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Clock,
  ChevronLeft,
  ChevronRight,
  X,
  type LucideIcon,
} from 'lucide-react';
import { CircleMarker, MapContainer, Polyline, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import AdminLayout from '../../components/Layout/AdminLayout';
import { Alert, Badge, Button, ImageLightbox } from '../../components/UI';
import { formatDateTime, getRelativeTime } from '../../utils/formatting';
import { useAuthStore } from '../../store/useAuthStore';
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
const GPS_ACCURACY_TOLERANCE_M = 50;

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
  const [open, setOpen] = useState(false);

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
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block group w-full h-full"
        aria-label={`Open ${label}`}
      >
        <img
          src={src}
          alt={label}
          className={className}
        />
      </button>
      {open && <ImageLightbox src={src} alt={label} caption={label} onClose={() => setOpen(false)} />}
    </>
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
      role: 'observer,party_agent,lga_agent,ward_agent',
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

// ── Verification shared palette ──────────────────────────────────────────────
type CheckTone = 'success' | 'warning' | 'danger' | 'info';

const toneClasses: Record<CheckTone, { box: string; icon: string }> = {
  success: { box: 'border-emerald-700/40 bg-emerald-950/20', icon: 'text-emerald-400' },
  warning: { box: 'border-amber-700/50 bg-amber-950/25', icon: 'text-amber-300' },
  danger: { box: 'border-red-700/50 bg-red-950/30', icon: 'text-red-400' },
  info: { box: 'border-slate-700/50 bg-slate-900/60', icon: 'text-slate-400' },
};

const StepHeading: React.FC<{ step: number; title: string; icon: LucideIcon }> = ({ step, title, icon: Icon }) => (
  <div className="flex items-center gap-2.5">
    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600/20 text-xs font-bold text-blue-300">{step}</span>
    <Icon size={15} className="text-blue-400" />
    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">{title}</h3>
  </div>
);

const FitBounds: React.FC<{ points: [number, number][]; signature: string }> = ({ points, signature }) => {
  const map = useMap();
  useEffect(() => {
    if (points.length < 2) return;
    map.fitBounds(points, { padding: [40, 40], maxZoom: 17 });
    // Signature captures the coordinates; points is stable for a given signature.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, signature]);
  return null;
};

const VerificationMap: React.FC<{ submitted: [number, number]; baseline: [number, number] | null }> = ({ submitted, baseline }) => {
  const points: [number, number][] = baseline ? [baseline, submitted] : [submitted];
  const signature = points.map(([lat, lng]) => `${lat.toFixed(6)},${lng.toFixed(6)}`).join('|');
  return (
    <div className="h-56 w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <MapContainer center={submitted} zoom={baseline ? 16 : 15} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" />
        <FitBounds points={points} signature={signature} />
        {baseline && (
          <Polyline positions={[baseline, submitted]} pathOptions={{ color: '#94a3b8', weight: 2, dashArray: '4 6' }} />
        )}
        {baseline && (
          <CircleMarker
            center={baseline}
            radius={9}
            pathOptions={{ color: '#16a34a', fillColor: '#22c55e', fillOpacity: 0.35, weight: 3, dashArray: '2 4' }}
          />
        )}
        <CircleMarker center={submitted} radius={9} pathOptions={{ color: '#b45309', fillColor: '#f59e0b', fillOpacity: 0.9, weight: 3 }} />
      </MapContainer>
    </div>
  );
};

const REVIEWER_CONFIRMATIONS: { id: string; label: string }[] = [
  { id: 'photos', label: 'I have examined the uploaded photo evidence in detail.' },
  { id: 'coords', label: 'The captured coordinates fall within this polling unit’s ward and LGA.' },
  { id: 'records', label: 'The location is consistent with official records and my field knowledge.' },
];

const REJECT_PRESETS = [
  'Coordinates are too far from the registered location.',
  'Photo evidence is unclear or does not show the polling unit.',
  'This is not the correct polling unit for the submission.',
  'Duplicate submission for this polling unit.',
];

// ── Verification Modal (full administrator verification process) ─────────────
interface VerificationModalProps {
  submission: PollingUnitSubmission;
  onClose: () => void;
  onResolved: (outcome: 'approved' | 'rejected', subject: string) => void;
}

const PollingUnitVerificationModal: React.FC<VerificationModalProps> = ({ submission: s, onClose, onResolved }) => {
  const isNew = s.submission_type === 'new_polling_unit';
  const isPending = s.status === 'pending';
  const title = isNew ? (s.proposed_name ?? 'Proposed polling unit') : (s.polling_unit?.name ?? 'Polling unit');
  const lgaLabel = s.polling_unit?.lga_name ?? s.ward?.lga_name ?? 'State LGA';
  const wardLabel = s.polling_unit?.ward_name ?? s.ward?.name ?? 'Ward';

  const distance = s.distance_from_existing_m;
  const baseline: [number, number] | null =
    s.polling_unit?.latitude != null && s.polling_unit?.longitude != null
      ? [Number(s.polling_unit.latitude), Number(s.polling_unit.longitude)]
      : null;
  const hasPhotos = (s.photos?.length ?? 0) > 0;
  const accuracyValid = s.accuracy_m < 1_000_000;

  const distanceVariant: CheckTone = distance === null
    ? 'info'
    : distance <= 50 ? 'success' : distance <= CONFLICT_DISTANCE_M ? 'warning' : 'danger';
  const distanceLabel = distance === null
    ? 'No registered baseline'
    : distance <= 50 ? 'Exact match (≤50 m)' : distance <= CONFLICT_DISTANCE_M ? 'Drift (50–200 m)' : 'High drift (>200 m)';
  const accuracyVariant: CheckTone = !accuracyValid
    ? 'danger'
    : s.accuracy_m <= 10 ? 'success' : s.accuracy_m <= GPS_ACCURACY_TOLERANCE_M ? 'warning' : 'danger';
  const accuracyLabel = accuracyValid ? `±${Math.round(s.accuracy_m)} m` : 'No device measurement';
  const hardFlag = (distance !== null && distance > CONFLICT_DISTANCE_M) || !accuracyValid || s.accuracy_m > GPS_ACCURACY_TOLERANCE_M;

  const [confirmations, setConfirmations] = useState<Record<string, boolean>>({});
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve');
  const [puCode, setPuCode] = useState('');
  const [name, setName] = useState('');
  const [approveNote, setApproveNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const confirmedCount = REVIEWER_CONFIRMATIONS.filter((item) => confirmations[item.id]).length;
  const allConfirmed = confirmedCount === REVIEWER_CONFIRMATIONS.length;
  const overrideNoteRequired = hardFlag;
  const canApprove = isPending && allConfirmed && (!isNew || puCode.trim().length > 0) && (!overrideNoteRequired || approveNote.trim().length > 0);
  const canReject = isPending && rejectReason.trim().length > 0;

  const approve = useMutation({
    mutationFn: () =>
      pollingUnitSubmissionsAPI.approve(s.id, {
        ...(isNew ? { pu_code: puCode.trim() } : {}),
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(approveNote.trim() ? { review_note: approveNote.trim() } : {}),
      }),
    onSuccess: () => onResolved('approved', title),
    onError: (err) => setError(extractError(err)),
  });

  const reject = useMutation({
    mutationFn: () => pollingUnitSubmissionsAPI.reject(s.id, rejectReason.trim()),
    onSuccess: () => onResolved('rejected', title),
    onError: (err) => setError(extractError(err)),
  });

  const busy = approve.isPending || reject.isPending;
  const submitDecision = () => {
    setError(null);
    if (decision === 'approve') approve.mutate();
    else reject.mutate();
  };

  const checks: { id: string; label: string; tone: CheckTone; detail: string; icon: LucideIcon }[] = [
    {
      id: 'photos',
      label: 'Photo evidence',
      tone: hasPhotos ? 'success' : 'danger',
      detail: hasPhotos
        ? `${s.photos!.length} evidence photo${s.photos!.length > 1 ? 's' : ''} attached`
        : 'No photo attached — the physical location cannot be confirmed',
      icon: hasPhotos ? CheckCircle2 : ImageOff,
    },
    {
      id: 'accuracy',
      label: 'Device GPS accuracy',
      tone: accuracyVariant,
      detail: accuracyValid ? `Device reported ${accuracyLabel}` : 'Point was set manually or on the map (no device measurement)',
      icon: Gauge,
    },
    {
      id: 'distance',
      label: 'Distance from registered point',
      tone: distanceVariant,
      detail: distance === null ? 'No registered baseline available for comparison' : `${Math.round(distance)} m from the registered coordinates`,
      icon: Ruler,
    },
  ];

  const footerHint = decision === 'approve'
    ? canApprove
      ? 'Ready to approve and register this location.'
      : `Complete the ${REVIEWER_CONFIRMATIONS.length} confirmations${isNew ? ', enter the official pu_code' : ''}${overrideNoteRequired ? ' and add an override note' : ''} to continue.`
    : canReject
      ? 'Ready to notify the observer with your reason.'
      : 'Enter a reason for rejection to continue.';

  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4 animate-[fadeIn_0.2s_ease-out]">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="verification-title"
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-700/60 bg-slate-900 shadow-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusVariant[s.status]}>{s.status}</Badge>
              <Badge variant="info">{isNew ? 'New PU Proposal' : 'Official PU GPS'}</Badge>
              {distance !== null && distance > CONFLICT_DISTANCE_M && <Badge variant="danger">High drift</Badge>}
            </div>
            <h2 id="verification-title" className="mt-2 truncate text-xl font-bold text-white">{title}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {lgaLabel} · Ward: {wardLabel}{s.polling_unit ? ` · ${s.polling_unit.pu_code}` : ''}
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
              <span>Submitted by <strong className="font-semibold text-slate-300">{s.submitter?.name ?? 'Observer'}</strong></span>
              <span className="flex items-center gap-1"><Clock size={11} /> {formatDateTime(s.captured_at)}</span>
              <span>{getRelativeTime(s.created_at)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            aria-label="Close verification dialog"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X size={19} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {!isPending && (
            <p className={`rounded-xl border p-3 text-xs ${s.status === 'approved' ? 'border-emerald-700/40 bg-emerald-950/20 text-emerald-200' : 'border-red-700/40 bg-red-950/25 text-red-200'}`}>
              This submission was already <strong className="font-semibold">{s.status}</strong>. The record below is read-only.
            </p>
          )}

          {/* Step 1 — Evidence */}
          <section className="space-y-3">
            <StepHeading step={1} title="Location & photo evidence" icon={Crosshair} />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-emerald-600/30 bg-emerald-950/20 p-3.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-emerald-400">INEC registered location</span>
                {baseline ? (
                  <p className="mt-1 font-mono text-sm font-bold text-white">{baseline[0].toFixed(5)}, {baseline[1].toFixed(5)}</p>
                ) : (
                  <p className="mt-1 text-xs text-slate-400">No baseline coordinates on record.</p>
                )}
              </div>
              <div className="rounded-xl border border-amber-600/30 bg-amber-950/20 p-3.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-amber-300">Observer captured location</span>
                <a href={mapLink(s.latitude, s.longitude)} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 font-mono text-sm font-bold text-amber-200 hover:underline">
                  {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)} <ExternalLink size={11} />
                </a>
                <a href={satelliteMapLink(s.latitude, s.longitude)} target="_blank" rel="noreferrer" className="mt-1 block text-[10px] text-amber-400/80 hover:text-amber-300">Open satellite view</a>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Device GPS accuracy</span>
                <div className="mt-1.5"><Badge variant={accuracyVariant}>{accuracyLabel}</Badge></div>
                <span className="mt-1 block text-[10px] text-slate-500">{accuracyValid ? 'Measured by the observer device' : 'Manual / map selection'}</span>
              </div>
            </div>

            <div className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${toneClasses[distanceVariant].box}`}>
              <Ruler size={15} className={`mt-0.5 shrink-0 ${toneClasses[distanceVariant].icon}`} />
              <span className="text-slate-200">
                {distance === null ? (
                  'No registered baseline is available to measure the offset for this polling unit.'
                ) : (
                  <>
                    <strong className="font-mono">{distance >= 1000 ? `${(distance / 1000).toFixed(2)} km` : `${Math.round(distance)} m`}</strong>{' '}
                    offset between the INEC registered point and the observer capture. <span className="text-slate-400">{distanceLabel}.</span>
                  </>
                )}
              </span>
            </div>

            <div className="space-y-2">
              <VerificationMap submitted={[s.latitude, s.longitude]} baseline={baseline} />
              <div className="flex flex-wrap items-center gap-4 px-1 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Observer captured point</span>
                {baseline && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-green-500" /> INEC registered location</span>}
              </div>
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Camera size={14} /> Photo evidence ({s.photos?.length ?? 0})
              </p>
              {hasPhotos ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {s.photos!.map((photo, index) => (
                    <EvidencePhoto key={photo.id} url={photo.url} label={`Evidence photo ${index + 1}`} />
                  ))}
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-xl border border-red-700/50 bg-red-950/30 p-3 text-xs text-red-200">
                  <ImageOff size={15} className="mt-0.5 shrink-0" />
                  <span>No verification photo was attached. Confirm the location using other evidence before deciding.</span>
                </div>
              )}
            </div>
          </section>

          {/* Step 2 — Verification */}
          <section className="space-y-3">
            <StepHeading step={2} title="Verification findings" icon={ListChecks} />

            <div className="grid grid-cols-1 gap-2">
              {checks.map((check) => {
                const tone = toneClasses[check.tone];
                const Icon = check.icon;
                return (
                  <div key={check.id} className={`flex items-start gap-3 rounded-xl border p-3 ${tone.box}`}>
                    <Icon size={16} className={`mt-0.5 shrink-0 ${tone.icon}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-200">{check.label}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{check.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <ShieldCheck size={14} className="text-blue-400" /> Reviewer confirmations
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {isPending ? 'Confirm each point before you can approve this location.' : 'Checklist recorded during review.'}
              </p>
              <div className="mt-3 space-y-1">
                {REVIEWER_CONFIRMATIONS.map((item) => (
                  <label key={item.id} className={`flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm ${isPending ? 'cursor-pointer hover:bg-slate-900/60' : 'opacity-80'}`}>
                    <input
                      type="checkbox"
                      disabled={!isPending}
                      checked={Boolean(confirmations[item.id])}
                      onChange={() => setConfirmations((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                      className="h-5 w-5 shrink-0 rounded border-slate-600 bg-slate-950 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-slate-300">{item.label}</span>
                  </label>
                ))}
              </div>
              <p className="mt-2 text-[11px] font-medium text-slate-500">{confirmedCount} of {REVIEWER_CONFIRMATIONS.length} confirmed</p>
            </div>
          </section>

          {/* Step 3 — Decision */}
          {isPending ? (
            <section className="space-y-3">
              <StepHeading step={3} title="Verification decision" icon={ShieldCheck} />

              <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950/50 p-1">
                <button
                  type="button"
                  onClick={() => setDecision('approve')}
                  aria-pressed={decision === 'approve'}
                  className={`flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-bold transition-colors ${decision === 'approve' ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/40' : 'text-slate-400 hover:text-white'}`}
                >
                  <ThumbsUp size={15} /> Approve
                </button>
                <button
                  type="button"
                  onClick={() => setDecision('reject')}
                  aria-pressed={decision === 'reject'}
                  className={`flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-bold transition-colors ${decision === 'reject' ? 'bg-red-600 text-white shadow-md shadow-red-900/40' : 'text-slate-400 hover:text-white'}`}
                >
                  <ThumbsDown size={15} /> Reject
                </button>
              </div>

              {decision === 'approve' ? (
                <div className="space-y-3 rounded-xl border border-emerald-800/40 bg-emerald-950/15 p-4">
                  <p className="text-[11px] text-emerald-200/80">
                    Approving writes these coordinates to the official polling-unit registry as the verified location{isNew ? ' and creates a new polling unit' : ''}.
                  </p>
                  {isNew && (
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-300">Official INEC pu_code <span className="text-red-400">*</span></span>
                      <input
                        value={puCode}
                        onChange={(e) => setPuCode(e.target.value)}
                        maxLength={50}
                        placeholder="e.g. S09-L150-W1746-P011"
                        className="w-full rounded-xl border border-slate-700/60 bg-slate-950/70 px-3.5 py-2.5 text-sm font-mono text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </label>
                  )}
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-300">Official name <span className="font-normal text-slate-500">(optional override)</span></span>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={255}
                      placeholder={isNew ? (s.proposed_name ?? 'Official polling unit name') : 'Keep current name'}
                      className="w-full rounded-xl border border-slate-700/60 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Verification note {overrideNoteRequired ? <span className="text-red-400">*</span> : <span className="font-normal text-slate-500">(optional)</span>}
                    </span>
                    <textarea
                      rows={2}
                      value={approveNote}
                      onChange={(e) => setApproveNote(e.target.value)}
                      maxLength={500}
                      placeholder={overrideNoteRequired ? 'Justify the override — automated checks flagged this capture.' : 'e.g. Confirmed via INEC signpost photo'}
                      className="w-full rounded-xl border border-slate-700/60 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    {overrideNoteRequired && <span className="mt-1 block text-[11px] text-amber-300">A note is required because automated checks flagged this capture.</span>}
                  </label>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-red-800/40 bg-red-950/15 p-4">
                  <p className="text-[11px] text-red-200/80">The observer is notified with your reason and can submit corrected evidence.</p>
                  <div className="flex flex-wrap gap-2">
                    {REJECT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRejectReason(preset)}
                        className="rounded-full border border-slate-700 bg-slate-900/60 px-3 py-1.5 text-[11px] text-slate-300 transition-colors hover:border-red-600/60 hover:text-white"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-300">Reason for rejection <span className="text-red-400">*</span></span>
                    <textarea
                      rows={3}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      maxLength={500}
                      placeholder="Explain what needs to be corrected."
                      className="w-full rounded-xl border border-slate-700/60 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-red-500 focus:outline-none"
                    />
                  </label>
                </div>
              )}
            </section>
          ) : s.review_note ? (
            <section className="space-y-2">
              <StepHeading step={3} title="Reviewer decision" icon={ShieldCheck} />
              <p className={`rounded-xl border p-3 text-xs ${s.status === 'approved' ? 'border-emerald-800/40 bg-emerald-950/20 text-emerald-200' : 'border-red-800/40 bg-red-950/20 text-red-200'}`}>
                <strong className="font-semibold capitalize">{s.status}</strong> — {s.review_note}
              </p>
            </section>
          ) : null}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-800 p-4 sm:p-5">
          {error && <div className="mb-3"><Alert variant="error" title="Action failed">{error}</Alert></div>}
          {isPending ? (
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-slate-400">{footerHint}</p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="ghost" onClick={onClose} disabled={busy} className="min-h-11">Cancel</Button>
                <Button
                  variant={decision === 'approve' ? 'success' : 'danger'}
                  onClick={submitDecision}
                  disabled={decision === 'approve' ? !canApprove || busy : !canReject || busy}
                  isLoading={busy}
                  className="min-h-11 font-bold"
                >
                  {decision === 'approve' ? <><ShieldCheck size={16} /> Approve &amp; register</> : <><ThumbsDown size={16} /> Confirm rejection</>}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <Button variant="ghost" onClick={onClose} className="min-h-11">Close</Button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

// ── Submission Card (compact summary; opens the verification modal) ──────────
const SubmissionCard: React.FC<{ submission: PollingUnitSubmission; onReview: (submission: PollingUnitSubmission) => void }> = ({
  submission: s,
  onReview,
}) => {
  const isNew = s.submission_type === 'new_polling_unit';
  const title = isNew ? (s.proposed_name ?? 'Proposed polling unit') : (s.polling_unit?.name ?? 'Polling unit');
  const lgaLabel = s.polling_unit?.lga_name ?? s.ward?.lga_name ?? 'State LGA';
  const wardLabel = s.polling_unit?.ward_name ?? s.ward?.name ?? 'Ward';
  const distance = s.distance_from_existing_m;
  const conflict = distance !== null && distance > CONFLICT_DISTANCE_M;
  const distanceVariant: CheckTone = distance === null
    ? 'info'
    : distance <= 50 ? 'success' : distance <= CONFLICT_DISTANCE_M ? 'warning' : 'danger';
  const distanceLabel = distance === null
    ? 'No baseline'
    : distance <= 50 ? 'Exact match' : distance <= CONFLICT_DISTANCE_M ? 'Drift' : 'High drift';
  const accuracyVariant: CheckTone = s.accuracy_m >= 1_000_000
    ? 'danger'
    : s.accuracy_m <= 10 ? 'success' : s.accuracy_m <= GPS_ACCURACY_TOLERANCE_M ? 'warning' : 'danger';
  const needsReviewAttention = distance === null || distance > 50 || s.accuracy_m > GPS_ACCURACY_TOLERANCE_M;
  const isPending = s.status === 'pending';

  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col gap-4 shadow-sm hover:border-slate-700/70 transition-all">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          {s.photos && s.photos.length > 0 ? (
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-700">
              <EvidencePhoto url={s.photos[0].url} label={`Evidence for ${title}`} className="h-14 w-14 object-cover" fallbackClassName="h-14 w-14" />
            </div>
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-red-800/40 bg-red-950/20 text-red-400">
              <ImageOff size={18} />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Badge variant={statusVariant[s.status]}>{s.status}</Badge>
              <Badge variant="info">{isNew ? 'New PU Proposal' : 'Official PU GPS'}</Badge>
              {conflict && <Badge variant="danger">Location Discrepancy</Badge>}
            </div>
            <h3 className="truncate text-lg font-bold text-white tracking-tight">{title}</h3>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {lgaLabel} · Ward: {wardLabel}{s.polling_unit ? ` · ${s.polling_unit.pu_code}` : ''}
            </p>
          </div>
        </div>
        <span className="whitespace-nowrap text-xs font-medium text-slate-500">{getRelativeTime(s.created_at)}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 border-y border-slate-800/80 py-2 text-xs text-slate-300 sm:grid-cols-4">
        <div>
          <span className="block text-slate-500">Submitted By</span>
          <span className="font-medium text-white">{s.submitter?.name ?? 'Observer'}</span>
        </div>
        <div>
          <span className="block text-slate-500">GPS accuracy</span>
          <Badge variant={accuracyVariant}>{s.accuracy_m >= 1_000_000 ? 'Not captured' : `±${Math.round(s.accuracy_m)} m`}</Badge>
        </div>
        <div>
          <span className="block text-slate-500">Distance</span>
          <Badge variant={distanceVariant}>{distance === null ? 'No baseline' : `${Math.round(distance)} m`}</Badge>
        </div>
        <div>
          <span className="block text-slate-500">Captured</span>
          <span className="font-medium text-white">{formatDateTime(s.captured_at)}</span>
        </div>
      </div>

      {needsReviewAttention && isPending && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-700/50 bg-amber-950/25 p-2.5 text-xs text-amber-200">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>
            Automated checks flagged this capture ({distanceLabel.toLowerCase()}, {s.accuracy_m >= 1_000_000 ? 'no GPS measurement' : `±${Math.round(s.accuracy_m)} m accuracy`}). Review the evidence before deciding.
          </span>
        </p>
      )}

      {s.status === 'rejected' && s.review_note && (
        <p className="rounded-xl border border-red-800/30 bg-red-950/20 p-2.5 text-xs text-red-300">
          <strong className="text-red-400">Rejected:</strong> {s.review_note}
        </p>
      )}
      {s.status === 'approved' && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
          <CheckCircle2 size={13} /> Approved &amp; registered{s.review_note ? ` — ${s.review_note}` : ''}
        </p>
      )}

      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck size={13} /> {isPending ? 'Awaiting administrator verification' : `Reviewed ${getRelativeTime(s.reviewed_at ?? s.created_at)}`}
        </span>
        <Button variant={isPending ? 'primary' : 'ghost'} onClick={() => onReview(s)} className="text-xs py-2 px-4">
          {isPending ? 'Review evidence' : 'View record'}
        </Button>
      </div>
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
  const user = useAuthStore((state) => state.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const reviewParam = searchParams.get('review');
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
  const [reviewing, setReviewing] = useState<PollingUnitSubmission | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const reviewScopeKey = [user?.id, user?.role_type ?? user?.role, user?.state_id];

  // Stats query
  const statsQuery = useQuery({
    queryKey: ['geography', 'pu-stats', ...reviewScopeKey],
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
    queryKey: ['admin', 'pu-submissions', ...reviewScopeKey, subStatus],
    queryFn: () => pollingUnitSubmissionsAPI.list(subStatus),
    enabled: activeTab === 'submissions',
    refetchInterval: 60_000,
  });

  const puList = puQuery.data?.data ?? [];
  const meta = puQuery.data?.meta;
  const submissionsList = submissionsQuery.data?.data ?? [];

  // Deep link: a verification notification opens /admin/polling-units?review=<id>.
  // Jump to the pending queue and open the matching submission's modal.
  useEffect(() => {
    if (!reviewParam) return;
    setActiveTab('submissions');
    setSubStatus('pending');
  }, [reviewParam]);

  useEffect(() => {
    if (!reviewParam || reviewing) return;
    const match = submissionsList.find((s) => String(s.id) === reviewParam);
    if (match) setReviewing(match);
  }, [reviewParam, submissionsList, reviewing]);

  const closeReview = () => {
    setReviewing(null);
    if (reviewParam) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('review');
        return next;
      }, { replace: true });
    }
  };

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

        {reviewNotice && (
          <Alert variant="success" title="Review recorded">
            {reviewNotice}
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
                <SubmissionCard key={s.id} submission={s} onReview={setReviewing} />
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

        {reviewing && (
          <PollingUnitVerificationModal
            submission={reviewing}
            onClose={closeReview}
            onResolved={(outcome, subject) => {
              closeReview();
              setReviewNotice(
                outcome === 'approved'
                  ? `${subject} was approved and written to the official registry. The observer has been notified.`
                  : `${subject} was rejected. The observer has been notified with the reason.`,
              );
              queryClient.invalidateQueries({ queryKey: ['admin', 'pu-submissions'] });
              queryClient.invalidateQueries({ queryKey: ['geography', 'pu-stats'] });
              queryClient.invalidateQueries({ queryKey: ['geography', 'polling-units'] });
              queryClient.invalidateQueries({ queryKey: ['gis'] });
              queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
            }}
          />
        )}
      </div>
    </AdminLayout>
  );
};

export default PollingUnitReviewPage;
