import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import axios from 'axios';
import {
  Camera,
  Crosshair,
  MapPin,
  CheckCircle2,
  Clock,
  XCircle,
  X,
  Layers,
  Info,
  Calendar,
  Maximize2,
  AlertTriangle,
} from 'lucide-react';
import { CircleMarker, MapContainer, Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../../api';
import { calculateDistance, useGeolocation } from '../../hooks/useGeolocation';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { Alert, Badge, Button, ImageLightbox } from '../../components/UI';
import { formatDateTime } from '../../utils/formatting';
import { db, type ObserverAssignment, type QueuedAction } from '../../storage/db';
import { syncManager } from '../../api/SyncManager';
import { useSyncStore } from '../../store/useSyncStore';
import { useMyAssignment } from '../Assignments/useMyAssignment';
import {
  pollingUnitSubmissionsAPI,
  type PollingUnitSubmission,
} from './api';

const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
const DEFAULT_NIGERIA_CENTER: [number, number] = [9.082, 8.6753];

interface PendingPhoto {
  file: File;
  previewUrl: string;
}

interface UpcomingElectionItem {
  id: number;
  state_id: number | null;
  title?: string | null;
  starts_at: string;
  ends_at?: string | null;
  status: string;
  election_name: string;
}

const statusVariant: Record<string, 'warning' | 'success' | 'danger'> = {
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
  return data?.message ?? (err instanceof Error ? err.message : 'Submission failed. Check your connection and try again.');
};

const isScheduleWindowActive = (schedule: { status?: string | null; ends_at?: string | null; starts_at?: string | null } | null | undefined): boolean => {
  if (!schedule) return false;
  if (schedule.status && schedule.status !== 'scheduled' && schedule.status !== 'active') {
    return false;
  }
  const cutoff = schedule.ends_at ?? schedule.starts_at;
  if (!cutoff) return true;
  const parsed = new Date(cutoff).getTime();
  return Number.isNaN(parsed) || parsed >= Date.now();
};

const MapClickHandler: React.FC<{ onLocationSelect: (lat: number, lng: number) => void }> = ({ onLocationSelect }) => {
  useMapEvents({
    click(e) {
      onLocationSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

const MapCenterController: React.FC<{ center: [number, number] }> = ({ center }) => {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, Math.max(map.getZoom(), 14), { duration: 0.8 });
  }, [center, map]);
  return null;
};

/** Fits the map to show both the INEC baseline and the observer point. */
const FitBoundsController: React.FC<{ points: [number, number][]; signature: string }> = ({ points, signature }) => {
  const map = useMap();
  useEffect(() => {
    if (points.length < 2) return;
    map.fitBounds(points, { padding: [45, 45], maxZoom: 17 });
    // Signature captures the coordinates; points is stable for a given signature.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, signature]);
  return null;
};

export const RegisterPollingUnit: React.FC = () => {
  const queryClient = useQueryClient();
  const {
    assignment,
    assignments,
    selectAssignment,
    isLoading: assignmentLoading,
    isOfflineCopy,
    refresh,
  } = useMyAssignment();
  const { position, startTracking } = useGeolocation();
  const isOnline = useSyncStore((s) => s.isOnline);

  const [latInput, setLatInput] = useState<string>('');
  const [lngInput, setLngInput] = useState<string>('');
  const [accuracyM, setAccuracyM] = useState<number>(10);
  const [capturedAt, setCapturedAt] = useState<string>(() => new Date().toISOString());
  const [coordsSource, setCoordsSource] = useState<'gps' | 'manual' | 'map' | 'unset'>('unset');

  const [lastSubmitted, setLastSubmitted] = useState<PollingUnitSubmission | null>(null);
  const [queuedMessage, setQueuedMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; label: string } | null>(null);

  const queuedSubmissions = useLiveQuery(
    () => db.queued_actions.filter((action) => action.type === 'POLLING_UNIT_SUBMISSION').toArray(),
    [],
  ) ?? [];

  useEffect(() => {
    const stop = startTracking();
    return () => {
      if (stop) stop();
    };
  }, [startTracking]);

  const photosRef = React.useRef<PendingPhoto[]>([]);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => {
    return () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
  }, []);

  const electionsQuery = useQuery({
    queryKey: ['observer', 'assignable-elections'],
    queryFn: async () =>
      (await api.get<{ data: UpcomingElectionItem[] }>('/elections/upcoming', {
        params: { assignable: 1 },
      })).data ?? [],
    enabled: isOnline,
    staleTime: 60_000,
  });

  const mine = useQuery({
    queryKey: ['polling-units', 'mine'],
    queryFn: () => pollingUnitSubmissionsAPI.mine(),
  });

  const activeElections = useMemo(() => electionsQuery.data ?? [], [electionsQuery.data]);
  const activeElectionIds = useMemo(
    () => new Set(activeElections.map((item) => item.id)),
    [activeElections],
  );

  const isAssignmentElectionActive = useMemo(() => {
    return (item: ObserverAssignment): boolean => {
      if (!item.election_schedule_id) return false;
      if (isOnline && electionsQuery.isSuccess) {
        return activeElectionIds.has(item.election_schedule_id);
      }
      if (item.election_schedule) {
        return isScheduleWindowActive(item.election_schedule);
      }
      const fallbackDate = new Date(item.election_date);
      fallbackDate.setHours(23, 59, 59, 999);
      return !Number.isNaN(fallbackDate.getTime()) && fallbackDate.getTime() >= Date.now();
    };
  }, [activeElectionIds, electionsQuery.isSuccess, isOnline]);

  const eligibleAssignments = useMemo(
    () =>
      assignments.filter(
        (item) => item.status === 'accepted' && isAssignmentElectionActive(item),
      ),
    [assignments, isAssignmentElectionActive],
  );

  const activeAssignment = useMemo(() => {
    if (assignment && eligibleAssignments.some((item) => item.id === assignment.id)) {
      return assignment;
    }
    return eligibleAssignments[0] ?? null;
  }, [assignment, eligibleAssignments]);

  const hasAnyActiveElection = useMemo(() => {
    if (isOnline && electionsQuery.isSuccess) {
      return activeElections.length > 0;
    }
    return assignments.some((item) => isAssignmentElectionActive(item));
  }, [activeElections.length, assignments, electionsQuery.isSuccess, isAssignmentElectionActive, isOnline]);

  const pendingAssignments = useMemo(
    () =>
      assignments.filter(
        (item) => item.status === 'pending_confirmation' && isAssignmentElectionActive(item),
      ),
    [assignments, isAssignmentElectionActive],
  );

  const pendingAssignment = useMemo(() => {
    if (assignment && pendingAssignments.some((item) => item.id === assignment.id)) {
      return assignment;
    }
    return pendingAssignments[0] ?? null;
  }, [assignment, pendingAssignments]);

  const isGateLoading = assignmentLoading || (isOnline && electionsQuery.isLoading);

  const clearPhotos = () => {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPhotos([]);
  };

  const addPhotos = (files: FileList | null) => {
    if (!files) return;
    setPhotoError(null);
    const accepted: PendingPhoto[] = [];
    for (const file of Array.from(files)) {
      if (!PHOTO_TYPES.includes(file.type) && !file.type.startsWith('image/')) {
        setPhotoError('Photos must be JPEG, PNG, JPG or WebP.');
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setPhotoError('Each photo must be 10 MB or smaller.');
        continue;
      }
      accepted.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    const room = MAX_PHOTOS - photos.length;
    if (accepted.length > room) {
      setPhotoError(`You can attach up to ${MAX_PHOTOS} photos.`);
      accepted.slice(room).forEach((p) => URL.revokeObjectURL(p.previewUrl));
    }
    setPhotos((current) => [...current, ...accepted.slice(0, Math.max(room, 0))]);
  };

  const removePhoto = (index: number) => {
    setPhotos((current) => {
      URL.revokeObjectURL(current[index].previewUrl);
      return current.filter((_, i) => i !== index);
    });
  };

  const handleCaptureLiveGPS = () => {
    setFormError(null);
    if (position) {
      setLatInput(position.latitude.toFixed(6));
      setLngInput(position.longitude.toFixed(6));
      setAccuracyM(Math.round(position.accuracy || 10));
      setCapturedAt(new Date(position.timestamp || Date.now()).toISOString());
      setCoordsSource('gps');
    } else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatInput(pos.coords.latitude.toFixed(6));
          setLngInput(pos.coords.longitude.toFixed(6));
          setAccuracyM(Math.round(pos.coords.accuracy || 10));
          setCapturedAt(new Date(pos.timestamp || Date.now()).toISOString());
          setCoordsSource('gps');
        },
        (err) => {
          setFormError(`Could not capture GPS: ${err.message}. You can set the pin on the map or enter coordinates manually.`);
        },
        { enableHighAccuracy: true, timeout: 5000 },
      );
    } else {
      setFormError('This device does not support GPS. Choose a point on the map or enter coordinates manually.');
    }
  };

  const handleMapLocationSelect = (lat: number, lng: number) => {
    setLatInput(lat.toFixed(6));
    setLngInput(lng.toFixed(6));
    setAccuracyM(1_000_000);
    setCapturedAt(new Date().toISOString());
    setCoordsSource('map');
    setFormError(null);
  };

  const parsedLat = parseFloat(latInput);
  const parsedLng = parseFloat(lngInput);
  const hasValidCoords =
    !Number.isNaN(parsedLat) &&
    !Number.isNaN(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const currentMapCenter: [number, number] = hasValidCoords
    ? [parsedLat, parsedLng]
    : activeAssignment?.polling_unit.latitude != null && activeAssignment?.polling_unit.longitude != null
      ? [Number(activeAssignment.polling_unit.latitude), Number(activeAssignment.polling_unit.longitude)]
      : DEFAULT_NIGERIA_CENTER;

  // INEC baseline (registered) vs the observer's captured point.
  const inecLat = activeAssignment?.polling_unit.latitude != null ? Number(activeAssignment.polling_unit.latitude) : null;
  const inecLng = activeAssignment?.polling_unit.longitude != null ? Number(activeAssignment.polling_unit.longitude) : null;
  const inecPoint: [number, number] | null = inecLat !== null && inecLng !== null ? [inecLat, inecLng] : null;
  const observerPoint: [number, number] | null = hasValidCoords ? [parsedLat, parsedLng] : null;

  const distanceM = inecPoint && observerPoint
    ? calculateDistance(inecPoint[0], inecPoint[1], observerPoint[0], observerPoint[1])
    : null;

  const fitPoints: [number, number][] = [];
  if (inecPoint) fitPoints.push(inecPoint);
  if (observerPoint) fitPoints.push(observerPoint);
  const fitSignature = fitPoints.map(([lat, lng]) => `${lat.toFixed(6)},${lng.toFixed(6)}`).join('|');

  const canSubmit =
    Boolean(activeAssignment) &&
    hasValidCoords &&
    coordsSource !== 'unset' &&
    photos.length > 0;

  useEffect(() => {
    const onSynced = (event: Event) => {
      if ((event as CustomEvent<{ type?: string }>).detail?.type === 'POLLING_UNIT_SUBMISSION') {
        queryClient.invalidateQueries({ queryKey: ['polling-units', 'mine'] });
      }
    };
    window.addEventListener('sync:action-complete', onSynced);
    return () => window.removeEventListener('sync:action-complete', onSynced);
  }, [queryClient]);

  const resetForm = () => {
    setLatInput('');
    setLngInput('');
    setAccuracyM(10);
    setCapturedAt(new Date().toISOString());
    setCoordsSource('unset');
    clearPhotos();
  };

  const submit = useMutation({
    mutationFn: async (submission: { payload: Record<string, unknown>; form: FormData }) => {
      if (!navigator.onLine || !isOnline) {
        await syncManager.queueAction('POLLING_UNIT_SUBMISSION', submission.payload, 10);
        return { queued: true as const };
      }
      try {
        const response = await pollingUnitSubmissionsAPI.submit(submission.form);
        return { queued: false as const, data: response.data };
      } catch (error) {
        if (axios.isAxiosError(error) && !error.response) {
          await syncManager.queueAction('POLLING_UNIT_SUBMISSION', submission.payload, 10);
          return { queued: true as const };
        }
        throw error;
      }
    },
    onSuccess: (res) => {
      if (res.queued) {
        setQueuedMessage('Saved on this device. It will sync when your connection is available.');
        setLastSubmitted(null);
      } else {
        setLastSubmitted(res.data);
        setQueuedMessage(null);
      }
      setFormError(null);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['polling-units', 'mine'] });
    },
    onError: (err) => setFormError(extractError(err)),
  });

  const respond = useMutation({
    mutationFn: (response: 'accept' | 'decline') =>
      api.post(`/assignments/${pendingAssignment?.id}/respond`, { response }),
    onSuccess: () => {
      void refresh();
      queryClient.invalidateQueries({ queryKey: ['observer', 'assignments'] });
    },
  });

  const handleSubmit = () => {
    if (!activeAssignment || !hasValidCoords || !canSubmit) return;
    setFormError(null);

    const payload: Record<string, unknown> = {
      submission_type: 'coordinates',
      polling_unit_id: String(activeAssignment.polling_unit_id),
      latitude: String(parsedLat),
      longitude: String(parsedLng),
      accuracy_m: String(accuracyM),
      captured_at: capturedAt || new Date().toISOString(),
      photos: photos.map(({ file }) => file),
    };

    const form = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (key === 'photos' && Array.isArray(value)) {
        value.forEach((photo) => form.append('photos[]', photo as Blob, (photo as File).name));
      } else form.append(key, String(value));
    });
    submit.mutate({ payload, form });
  };

  const matchedElection = activeAssignment?.election_schedule_id
    ? activeElections.find((item) => item.id === activeAssignment.election_schedule_id)
    : undefined;

  const electionLabel =
    activeAssignment?.election_schedule?.title ||
    matchedElection?.title ||
    activeAssignment?.election_schedule?.election?.name ||
    matchedElection?.election_name ||
    'Assigned election';

  return (
    <ObserverLayout
      title="Verify Polling Unit Location"
      subtitle="GROUND CAPTURE & PHOTO EVIDENCE"
      backTo="/dashboard"
      onRefresh={() => {
        void refresh();
        void queryClient.invalidateQueries({ queryKey: ['observer', 'assignable-elections'] });
        void queryClient.invalidateQueries({ queryKey: ['polling-units', 'mine'] });
      }}
      isRefreshing={assignmentLoading || electionsQuery.isFetching || mine.isFetching}
    >
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        {queuedMessage && <Alert variant="success" title="Submission saved offline">{queuedMessage}</Alert>}
        {lastSubmitted && (
          <Alert variant="success" title="Submitted for Admin Review!">
            <div className="flex flex-col gap-1 text-xs">
              <p>
                Coordinates for {lastSubmitted.polling_unit?.name ?? 'your assigned polling unit'} submitted successfully.
              </p>
              <p className="text-emerald-400 font-medium">
                Your state administrator can review the coordinate evidence and approve the polling-unit location.
              </p>
            </div>
          </Alert>
        )}

        {isGateLoading && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-300">
            Checking active elections and your polling unit assignment…
          </section>
        )}

        {!isGateLoading && !activeAssignment && (
          <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-sm">
            {!hasAnyActiveElection ? (
              <Alert variant="error" title="No active election scheduled for your state">
                Polling unit location verification is only available after the Super Admin schedules an active election for your state and your administrator assigns you to a polling unit.
              </Alert>
            ) : pendingAssignment ? (
              <>
                <Alert variant="warning" title="Accept your polling unit assignment first">
                  Accept your assignment before capturing polling unit coordinates and evidence photos.
                </Alert>
                <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">Assignment awaiting your confirmation</p>
                  <p className="mt-1 text-sm font-semibold text-white">{pendingAssignment.polling_unit.name}</p>
                  <p className="mt-0.5 font-mono text-xs text-blue-300">
                    {pendingAssignment.polling_unit.pu_code}
                    {pendingAssignment.polling_unit.ward?.name && ` · Ward: ${pendingAssignment.polling_unit.ward.name}`}
                    {pendingAssignment.polling_unit.ward?.lga?.name && ` · LGA: ${pendingAssignment.polling_unit.ward.lga.name}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={respond.isPending}
                    onClick={() => respond.mutate('accept')}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                  >
                    <CheckCircle2 size={15} /> {respond.isPending ? 'Saving…' : 'Accept assignment'}
                  </button>
                  <button
                    type="button"
                    disabled={respond.isPending}
                    onClick={() => respond.mutate('decline')}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                  >
                    <XCircle size={15} /> Decline
                  </button>
                </div>
                {respond.isError && (
                  <p role="alert" className="text-xs text-rose-400">{extractError(respond.error)}</p>
                )}
              </>
            ) : (
              <Alert variant="error" title="No active polling-unit assignment">
                You must be assigned to a polling unit for an active election by your state administrator before you can submit location verification.
              </Alert>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
              >
                Back to Overview
              </Link>
            </div>
          </section>
        )}

        {!isGateLoading && activeAssignment && (
          <>
            {/* STEP 1: Assigned Polling Unit & Election */}
            <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-blue-400 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-600/20 text-blue-400 text-xs flex items-center justify-center font-bold">1</span>
                  Assigned Polling Unit
                </h2>
                <span className="text-[11px] text-slate-500">Step 1 of 3</span>
              </div>

              {eligibleAssignments.length > 1 && (
                <div className="flex flex-col gap-2">
                  <label htmlFor="assigned-pu-switcher" className="text-xs font-semibold text-slate-300">
                    Choose one of your active assignments
                  </label>
                  <select
                    id="assigned-pu-switcher"
                    value={activeAssignment.id}
                    onChange={(e) => {
                      selectAssignment(Number(e.target.value));
                      resetForm();
                    }}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    {eligibleAssignments.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.polling_unit.pu_code} · {item.polling_unit.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-white">{activeAssignment.polling_unit.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-blue-300">
                      {activeAssignment.polling_unit.pu_code}
                      {activeAssignment.polling_unit.ward?.name && ` · Ward: ${activeAssignment.polling_unit.ward.name}`}
                      {activeAssignment.polling_unit.ward?.lga?.name && ` · LGA: ${activeAssignment.polling_unit.ward.lga.name}`}
                    </p>
                  </div>
                  {activeAssignment.polling_unit.latitude !== null && activeAssignment.polling_unit.longitude !== null ? (
                    <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                      Registered
                    </span>
                  ) : (
                    <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400">
                      Needs GPS
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300 pt-2 border-t border-blue-500/20">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={13} className="text-blue-400" />
                    {electionLabel}
                  </span>
                  <span className="text-slate-400">
                    Election date: {formatDateTime(activeAssignment.election_date)}
                    {isOfflineCopy ? ' · Offline assignment copy' : ''}
                  </span>
                </div>
              </div>
            </section>

            {/* STEP 2: Location & Coordinates Capture */}
            <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-blue-400 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-600/20 text-blue-400 text-xs flex items-center justify-center font-bold">2</span>
                  Capture Location & GPS Coordinates
                </h2>
                <span className="text-[11px] text-slate-500">Step 2 of 3</span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-800 bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${position ? 'bg-blue-500/10 text-blue-400' : 'bg-slate-800 text-slate-500'}`}>
                    <MapPin size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="text-xs font-semibold text-white">
                        {position
                          ? `Device GPS Live (±${Math.round(position.accuracy)}m)`
                          : 'GPS Coordinate Capture'}
                      </div>
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        Source: {coordsSource}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {position
                        ? `Lat: ${position.latitude.toFixed(5)}, Lng: ${position.longitude.toFixed(5)}`
                        : 'Capture live GPS, choose a point on the map, or enter coordinates manually'}
                    </div>
                    {coordsSource === 'gps' && accuracyM > 50 && (
                      <div className="text-[11px] text-red-300">Low GPS precision. This is a warning for the reviewer; the state administrator can still decide whether to approve.</div>
                    )}
                    {coordsSource !== 'gps' && coordsSource !== 'unset' && (
                      <div className="text-[11px] text-red-300">Manually selected coordinates have no device GPS accuracy measurement and will be clearly flagged for review.</div>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  onClick={handleCaptureLiveGPS}
                  className="shrink-0 flex items-center justify-center gap-2 text-xs py-2.5 px-4 font-bold"
                >
                  <Crosshair size={16} />
                  Capture Live GPS
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
                    Latitude (°N)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={latInput}
                    onChange={(e) => {
                      setLatInput(e.target.value);
                      setCoordsSource('manual');
                      setAccuracyM(1_000_000);
                      setCapturedAt(new Date().toISOString());
                    }}
                    placeholder="e.g. 12.990800"
                    className="w-full rounded-xl border border-slate-700/60 bg-slate-950/70 py-3 px-3.5 text-sm text-white font-mono placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
                    Longitude (°E)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={lngInput}
                    onChange={(e) => {
                      setLngInput(e.target.value);
                      setCoordsSource('manual');
                      setAccuracyM(1_000_000);
                      setCapturedAt(new Date().toISOString());
                    }}
                    placeholder="e.g. 7.601800"
                    className="w-full rounded-xl border border-slate-700/60 bg-slate-950/70 py-3 px-3.5 text-sm text-white font-mono placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors"
                  />
                </div>
              </div>

              {/* INEC baseline vs observer capture cross-check */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Crosshair size={14} className="text-blue-400" /> Coordinate Cross-Check
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-emerald-600/30 bg-emerald-950/20 p-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">INEC registered location</div>
                    {inecPoint ? (
                      <div className="mt-1 font-mono text-xs text-white">{inecLat!.toFixed(5)}, {inecLng!.toFixed(5)}</div>
                    ) : (
                      <div className="mt-1 text-xs text-slate-400">No baseline coordinates on record.</div>
                    )}
                  </div>
                  <div className="rounded-lg border border-amber-600/30 bg-amber-950/20 p-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">Your captured location</div>
                    {observerPoint ? (
                      <div className="mt-1 font-mono text-xs text-white">{parsedLat.toFixed(5)}, {parsedLng.toFixed(5)}</div>
                    ) : (
                      <div className="mt-1 text-xs text-slate-400">Capture GPS to compare.</div>
                    )}
                  </div>
                </div>

                {distanceM !== null ? (
                  <div
                    className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                      distanceM <= 50
                        ? 'border-emerald-600/40 bg-emerald-950/20 text-emerald-200'
                        : distanceM <= 200
                          ? 'border-amber-600/40 bg-amber-950/25 text-amber-200'
                          : 'border-red-700/50 bg-red-950/30 text-red-200'
                    }`}
                  >
                    {distanceM <= 50 ? (
                      <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                    ) : (
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                    )}
                    <span>
                      <strong className="font-mono">
                        {distanceM >= 1000 ? `${(distanceM / 1000).toFixed(2)} km` : `${Math.round(distanceM)} m`}
                      </strong>{' '}
                      from the INEC registered point.{' '}
                      {distanceM <= 50
                        ? 'Within tolerance.'
                        : distanceM <= 200
                          ? 'Moderate offset — flagged to the reviewer.'
                          : 'Far from the registered location — will be flagged.'}
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Both the INEC baseline and your captured coordinates are required to measure the offset.
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold uppercase tracking-wider flex items-center gap-1.5">
                    <Layers size={14} /> Interactive Pinpoint Map
                  </span>
                  <span className="text-[11px] text-slate-500">Tap anywhere on map to drop pin</span>
                </div>

                <div className="h-56 w-full rounded-xl overflow-hidden border border-slate-800 relative z-10 bg-slate-950">
                  <MapContainer
                    center={currentMapCenter}
                    zoom={hasValidCoords ? 14 : inecPoint ? 14 : 6}
                    scrollWheelZoom={false}
                    style={{ height: '100%', width: '100%' }}
                  >
                    <TileLayer
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      attribution="&copy; OpenStreetMap"
                    />
                    <MapClickHandler onLocationSelect={handleMapLocationSelect} />

                    {inecPoint && observerPoint ? (
                      <FitBoundsController points={fitPoints} signature={fitSignature} />
                    ) : (
                      hasValidCoords && <MapCenterController center={[parsedLat, parsedLng]} />
                    )}

                    {inecPoint && observerPoint && (
                      <Polyline
                        positions={[inecPoint, observerPoint]}
                        pathOptions={{ color: '#94a3b8', weight: 2, dashArray: '4 6' }}
                      />
                    )}

                    {inecPoint && (
                      <CircleMarker
                        center={inecPoint}
                        radius={9}
                        pathOptions={{
                          color: '#16a34a',
                          fillColor: '#22c55e',
                          fillOpacity: 0.35,
                          weight: 3,
                          dashArray: '2 4',
                        }}
                      />
                    )}

                    {observerPoint && (
                      <CircleMarker
                        center={observerPoint}
                        radius={9}
                        pathOptions={{
                          color: '#b45309',
                          fillColor: '#f59e0b',
                          fillOpacity: 0.9,
                          weight: 3,
                        }}
                      />
                    )}
                  </MapContainer>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full border-2 border-dashed border-green-500" /> INEC registered location
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-amber-500" /> Your captured location
                  </span>
                </div>
              </div>

            </section>

            {/* STEP 3: Photo Evidence */}
            <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-blue-400 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-600/20 text-blue-400 text-xs flex items-center justify-center font-bold">3</span>
                  Photo Evidence
                </h2>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">Step 3 of 3</span>
                </div>
              </div>

              <p className="text-xs text-slate-400">
                Photograph the polling point, building entrance, or INEC signpost so the administrator can confirm and approve the location. Attach 1–{MAX_PHOTOS} photos.
              </p>

              {photos.length < MAX_PHOTOS && (
                <label className="flex flex-col sm:flex-row items-center justify-center gap-2.5 rounded-xl border border-dashed border-slate-700 bg-slate-950/50 py-5 px-4 text-sm font-semibold text-slate-300 cursor-pointer hover:border-blue-500/60 hover:bg-slate-900/80 transition-all">
                  <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                    <Camera size={20} />
                  </div>
                  <div className="text-center sm:text-left">
                    <div>{photos.length === 0 ? 'Take or choose photo' : 'Add another photo'}</div>
                    <div className="text-[11px] text-slate-500 font-normal">Supports camera capture, PNG, JPG, WebP</div>
                  </div>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/jpg"
                    capture="environment"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      addPhotos(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}

              {photoError && <p className="text-xs text-amber-300">{photoError}</p>}

              {photos.length > 0 && (
                <ul className="grid grid-cols-3 gap-3">
                  {photos.map((p, index) => (
                    <li key={p.previewUrl} className="relative group rounded-xl overflow-hidden border border-slate-700 bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setLightbox({ src: p.previewUrl, label: `Evidence photo ${index + 1}` })}
                        className="block w-full"
                        aria-label={`View evidence photo ${index + 1}`}
                      >
                        <img
                          src={p.previewUrl}
                          alt={`Evidence ${index + 1}`}
                          className="h-28 w-full object-cover"
                        />
                        <span className="absolute top-1.5 left-1.5 rounded-md bg-slate-900/80 p-1 text-slate-200">
                          <Maximize2 size={13} />
                        </span>
                      </button>
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent opacity-80" />
                      <button
                        type="button"
                        onClick={() => removePhoto(index)}
                        className="absolute top-1.5 right-1.5 rounded-full bg-slate-900/90 p-1.5 text-slate-300 hover:text-red-400 hover:bg-slate-900 transition-colors"
                        aria-label={`Remove photo ${index + 1}`}
                      >
                        <X size={14} />
                      </button>
                      <span className="absolute bottom-1.5 left-2 text-[10px] font-semibold text-slate-300">
                        Photo {index + 1}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {photos.length === 0 && (
                <p className="text-xs text-amber-300/80 flex items-center gap-1.5">
                  <Info size={14} /> At least 1 photo is required for administrator review.
                </p>
              )}
            </section>

            {formError && <Alert variant="error" title="Submission Error">{formError}</Alert>}

            <Button
              onClick={handleSubmit}
              disabled={!canSubmit || submit.isPending}
              isLoading={submit.isPending}
              fullWidth
              size="lg"
              variant="primary"
              className="py-3.5 font-bold shadow-lg shadow-blue-600/20"
            >
              Submit Coordinates for Admin Review
            </Button>
          </>
        )}

        {/* Submissions History */}
        <section className="flex flex-col gap-3 pt-4 border-t border-slate-800">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Your Location Submissions
            </h2>
            <span className="text-xs text-slate-500 font-mono">
              {(mine.data?.data ?? []).length} total
            </span>
          </div>

          {mine.isLoading && <p className="text-xs text-slate-400">Loading submissions history...</p>}

          {!mine.isLoading && (mine.data?.data ?? []).length === 0 && (
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/30 p-6 text-center text-xs text-slate-500">
              No submissions recorded yet on this device.
            </div>
          )}

          <ul className="flex flex-col gap-2.5">
            {queuedSubmissions.map((action: QueuedAction) => (
              <li key={action.id} className="rounded-xl border border-amber-800/40 bg-amber-950/20 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {String(action.payload.proposed_name || (action.payload.submission_type === 'coordinates' ? `Polling unit ${action.payload.polling_unit_id}` : 'New polling unit'))}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">Saved {formatDateTime(action.created_at)} · {Array.isArray(action.payload.photos) ? action.payload.photos.length : 0} evidence photo(s)</div>
                    {action.last_error && <div className="mt-2 text-xs text-red-300">{action.last_error}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={action.status === 'failed' || action.status === 'conflict' ? 'danger' : action.status === 'synced' ? 'success' : 'warning'}>
                      {action.status === 'synced' ? 'Synced' : action.status === 'syncing' ? 'Syncing' : action.status === 'pending' ? 'Waiting to sync' : action.status}
                    </Badge>
                    {(action.status === 'failed' || action.status === 'conflict') && (
                      <button type="button" onClick={() => void syncManager.retryAction(action.id)} className="text-xs text-blue-300 hover:text-white">Retry</button>
                    )}
                  </div>
                </div>
              </li>
            ))}
            {(mine.data?.data ?? []).map((s) => (
              <li key={s.id} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 hover:border-slate-700 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {s.submission_type === 'new_polling_unit'
                        ? s.proposed_name
                        : s.polling_unit?.name ?? 'Polling unit'}
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-2 mt-1">
                      <span className="font-mono text-blue-400">
                        {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Clock size={12} /> {formatDateTime(s.captured_at)}
                      </span>
                    </div>
                  </div>
                  <Badge variant={statusVariant[s.status] ?? 'default'}>
                    {s.status === 'pending' ? 'Pending Review' : s.status}
                  </Badge>
                </div>

                {s.status === 'rejected' && s.review_note && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-red-950/30 border border-red-800/30 p-2.5 text-xs text-red-300">
                    <XCircle size={14} className="shrink-0 mt-0.5 text-red-400" />
                    <span><strong>Review Note:</strong> {s.review_note}</span>
                  </div>
                )}
                {s.status === 'approved' && (
                  <div className="mt-2 text-xs text-emerald-400 flex items-center gap-1.5 font-medium">
                    <CheckCircle2 size={13} /> Approved by Admin — Registered on Official Map
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {lightbox && (
        <ImageLightbox
          src={lightbox.src}
          alt={lightbox.label}
          caption={lightbox.label}
          onClose={() => setLightbox(null)}
        />
      )}
    </ObserverLayout>
  );
};

export default RegisterPollingUnit;
