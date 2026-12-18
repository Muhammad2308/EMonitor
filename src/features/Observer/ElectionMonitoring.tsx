import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Camera, CircleStop, Clock3, LoaderCircle, MapPin, Mic, Video, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../api';
import { useMyAssignment } from '../Assignments/useMyAssignment';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { syncManager } from '../../api/SyncManager';
import { db, type Incident } from '../../storage/db';
import { useAuthStore } from '../../store/useAuthStore';

type MediaType = 'image' | 'audio' | 'video';
type Attachment = { type: MediaType; file: File };
type IncidentCategory = { id: number; name: string };
type GeolocationPoint = { latitude: number; longitude: number; accuracy: number; capturedAt: string };

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const MAX_RECORDING_SECONDS = 30;

function errorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } }).response;
    const firstFieldError = response?.data?.errors
      ? Object.values(response.data.errors).flat()[0]
      : undefined;
    if (firstFieldError) return firstFieldError;
    if (response?.data?.message) return response.data.message;
  }
  return error instanceof Error ? error.message : 'The request could not be completed.';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 100) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function extensionFor(mimeType: string, type: 'audio' | 'video'): string {
  if (mimeType.includes('mp4')) return type === 'audio' ? 'm4a' : 'mp4';
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('webm')) return 'webm';
  return type === 'audio' ? 'wav' : 'mp4';
}

function formatElapsedTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
}

export const ElectionMonitoring: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const user = useAuthStore((state) => state.user);
  const { assignment, isLoading } = useMyAssignment();
  const [monitoring, setMonitoring] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [point, setPoint] = useState<GeolocationPoint | null>(null);
  const [locationMessage, setLocationMessage] = useState('Location sharing is off.');
  const [locationError, setLocationError] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [incidentId, setIncidentId] = useState('');
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [recordingType, setRecordingType] = useState<'audio' | 'video' | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [monitoringSeconds, setMonitoringSeconds] = useState(0);
  const [mediaError, setMediaError] = useState('');
  const monitoringStartedAt = useRef<number | null>(null);
  const watchId = useRef<number | null>(null);
  const lastLocationSentAt = useRef(0);
  const postingLocation = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const mediaStream = useRef<MediaStream | null>(null);
  const recordingParts = useRef<Blob[]>([]);
  const recordingTimer = useRef<number | null>(null);
  const canStart = assignment?.status === 'accepted'
    && Boolean(assignment.election_schedule_id)
    && assignment.polling_unit.is_registered === true
    && assignment.polling_unit.latitude !== null
    && assignment.polling_unit.longitude !== null;

  const categories = useQuery({
    queryKey: ['incident-categories'],
    queryFn: () => api.get<IncidentCategory[]>('/geography/categories'),
    staleTime: 10 * 60_000,
  });

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  const sendLocation = useCallback(async (position: GeolocationPosition) => {
    const capturedAt = new Date(position.timestamp).toISOString();
    const nextPoint = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      capturedAt,
    };
    setPoint(nextPoint);
    setLocationError('');
    setLocationMessage(`GPS fix acquired (±${Math.round(position.coords.accuracy)} m).`);

    if (!navigator.onLine) {
      setLocationMessage('GPS fix acquired; waiting for an internet connection to share it.');
      return;
    }
    if (postingLocation.current || Date.now() - lastLocationSentAt.current < 20_000) return;

    postingLocation.current = true;
    try {
      await api.post('/observers/location', {
        latitude: nextPoint.latitude,
        longitude: nextPoint.longitude,
        captured_at: capturedAt,
      });
      lastLocationSentAt.current = Date.now();
      setLocationMessage(`Live location shared · ±${Math.round(nextPoint.accuracy)} m accuracy.`);
    } catch (requestError) {
      setLocationError(errorMessage(requestError));
      setLocationMessage('GPS is available, but the latest location could not be shared.');
    } finally {
      postingLocation.current = false;
    }
  }, []);

  useEffect(() => {
    if (!monitoring) return undefined;
    watchId.current = navigator.geolocation.watchPosition(
      (position) => { void sendLocation(position); },
      (geoError) => {
        setLocationError(geoError.message);
        setLocationMessage(geoError.code === geoError.PERMISSION_DENIED
          ? 'Location permission was denied. Allow location access in browser settings.'
          : 'Unable to get a GPS fix. Check the device location setting and try again.');
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );

    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [monitoring, sendLocation]);

  useEffect(() => {
    if (!monitoring || monitoringStartedAt.current === null) return undefined;
    const startedAt = monitoringStartedAt.current;
    const updateElapsedTime = () => setMonitoringSeconds(Math.floor((Date.now() - startedAt) / 1000));
    const timer = window.setInterval(updateElapsedTime, 1_000);
    return () => window.clearInterval(timer);
  }, [monitoring]);

  const recordingStopped = useRef(false);
  const stopFallbackTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (recordingTimer.current !== null) window.clearInterval(recordingTimer.current);
    if (stopFallbackTimer.current !== null) window.clearTimeout(stopFallbackTimer.current);
    if (recorder.current && recorder.current.state !== 'inactive') {
      try {
        recorder.current.stop();
      } catch {
        // Ignore cleanup stop errors on unmount
      }
    }
    mediaStream.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const finalizeRecording = (type: 'audio' | 'video', mimeHint: string) => {
    if (recordingStopped.current) return;
    recordingStopped.current = true;
    if (recordingTimer.current !== null) {
      window.clearInterval(recordingTimer.current);
      recordingTimer.current = null;
    }
    if (stopFallbackTimer.current !== null) {
      window.clearTimeout(stopFallbackTimer.current);
      stopFallbackTimer.current = null;
    }

    const fallbackMime = type === 'audio' ? 'audio/webm' : 'video/webm';
    const blob = new Blob(recordingParts.current, { type: mimeHint || fallbackMime });
    mediaStream.current?.getTracks().forEach((track) => track.stop());
    mediaStream.current = null;
    recorder.current = null;
    setRecordingType(null);
    setRecordingSeconds(0);

    if (blob.size === 0) {
      setMediaError('No recording data was captured. Try recording for at least 1 second and check permissions.');
      return;
    }
    if (blob.size > MAX_MEDIA_BYTES) {
      setMediaError('This recording is over 20 MB. Record a shorter clip and try again.');
      return;
    }
    const file = new File([blob], `observer-${type}-${Date.now()}.${extensionFor(blob.type, type)}`, { type: blob.type });
    setAttachments((existing) => [...existing.filter((item) => item.type !== type), { type, file }]);
  };

  const stopRecording = () => {
    if (recordingTimer.current !== null) {
      window.clearInterval(recordingTimer.current);
      recordingTimer.current = null;
    }
    const activeRecorder = recorder.current;
    const activeType = recordingType;
    if (!activeRecorder) {
      mediaStream.current?.getTracks().forEach((track) => track.stop());
      mediaStream.current = null;
      setRecordingType(null);
      setRecordingSeconds(0);
      return;
    }
    const mimeHint = activeRecorder.mimeType || (activeType === 'audio' ? 'audio/webm' : 'video/webm');
    try {
      if (activeRecorder.state === 'recording' && typeof activeRecorder.requestData === 'function') {
        activeRecorder.requestData();
      }
      if (activeRecorder.state !== 'inactive') {
        activeRecorder.stop();
      } else if (activeType) {
        finalizeRecording(activeType, mimeHint);
        return;
      }
    } catch {
      if (activeType) {
        finalizeRecording(activeType, mimeHint);
        return;
      }
    }
    if (activeType) {
      if (stopFallbackTimer.current !== null) window.clearTimeout(stopFallbackTimer.current);
      stopFallbackTimer.current = window.setTimeout(() => {
        finalizeRecording(activeType, mimeHint);
      }, 1_500);
    }
  };

  const startRecording = async (type: 'audio' | 'video') => {
    setMediaError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMediaError('This browser does not support recording. Use a recent browser or upload a photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: type === 'audio',
        video: type === 'video' ? { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } : false,
      });
      mediaStream.current = stream;
      const candidates = type === 'audio'
        ? ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
        : ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
      const mimeType = candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate));
      const activeRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordingParts.current = [];
      recordingStopped.current = false;
      activeRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordingParts.current.push(event.data);
      };
      activeRecorder.onerror = () => {
        setMediaError('Recording failed. Check microphone/camera permissions and try again.');
        finalizeRecording(type, activeRecorder.mimeType);
      };
      activeRecorder.onstop = () => {
        finalizeRecording(type, activeRecorder.mimeType);
      };
      recorder.current = activeRecorder;
      activeRecorder.start(1_000);
      setRecordingType(type);
      setRecordingSeconds(0);
      recordingTimer.current = window.setInterval(() => {
        setRecordingSeconds((seconds) => {
          if (seconds + 1 >= MAX_RECORDING_SECONDS) stopRecording();
          return seconds + 1;
        });
      }, 1_000);
    } catch (recordError) {
      setMediaError(errorMessage(recordError));
      mediaStream.current?.getTracks().forEach((track) => track.stop());
      mediaStream.current = null;
      recorder.current = null;
      setRecordingType(null);
      setRecordingSeconds(0);
    }
  };

  const attachImage = (file?: File) => {
    setMediaError('');
    if (!file) return;
    if (file.size === 0) {
      setMediaError('The selected image file is empty. Choose a valid image.');
      return;
    }
    if (file.size > MAX_MEDIA_BYTES) {
      setMediaError('Choose an image smaller than 20 MB.');
      return;
    }
    setAttachments((existing) => [...existing.filter((item) => item.type !== 'image'), { type: 'image', file }]);
  };

  const uploadPendingMedia = async (id: string) => {
    const remaining = attachments.filter(({ type }) => !uploaded.includes(type));
    const failed: string[] = [];
    for (const attachment of remaining) {
      try {
        const form = new FormData();
        form.append('incident_id', id);
        form.append('type', attachment.type);
        form.append('file', attachment.file, attachment.file.name);
        await api.post('/incidents/media', form, { headers: { 'Content-Type': 'multipart/form-data' } });
        setUploaded((current) => [...current, attachment.type]);
      } catch (uploadError) {
        failed.push(`${attachment.type} (${errorMessage(uploadError)})`);
      }
    }
    return failed;
  };

  const submitIncident = async () => {
    if (!assignment || !user || assignment.status !== 'accepted' || !assignment.polling_unit.is_registered || !selectedCategory || !point || submitting) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      if (!online) {
        const id = crypto.randomUUID();
        const incident: Incident = {
          id,
          user_id: user.id,
          election_schedule_id: assignment.election_schedule_id,
          polling_unit_id: assignment.polling_unit_id,
          category_id: Number(selectedCategory),
          severity,
          description: description.trim(),
          incident_time: new Date().toISOString(),
          latitude: point.latitude,
          longitude: point.longitude,
          location_accuracy_m: point.accuracy,
          sync_status: 'pending',
          created_at: new Date().toISOString(),
        };
        await db.incidents.add(incident);
        const incidentPayload: Record<string, unknown> = { ...incident };
        await syncManager.queueAction('CREATE_INCIDENT', incidentPayload, 20);
        for (const attachment of attachments) {
          await syncManager.queueAction('UPLOAD_MEDIA', {
            incident_id: id,
            type: attachment.type,
            file: attachment.file,
          }, 30, id);
        }
        setNotice(`Incident saved on this device. It has not been sent to your State Admin yet. Reference: ${id}`);
        setIncidentId('');
        setUploaded([]);
        setAttachments([]);
        setDescription('');
        setSelectedCategory('');
        setSeverity('medium');
        return;
      }

      let id = incidentId;
      if (!id) {
        const response = await api.post<{ incident: { id: string } }>('/incidents/report', {
          polling_unit_id: assignment.polling_unit_id,
          category_id: Number(selectedCategory),
          severity,
          description: description.trim(),
          incident_time: new Date().toISOString(),
          latitude: point.latitude,
          longitude: point.longitude,
          location_accuracy_m: point.accuracy,
          captured_at: point.capturedAt,
        });
        id = response.incident.id;
        setIncidentId(id);
      }
      const failed = await uploadPendingMedia(id);
      if (failed.length > 0) {
        setError(`Incident ${id} was recorded. Evidence upload failed for: ${failed.join(', ')}. Retry without creating a duplicate incident.`);
        return;
      }
      setNotice(`Incident sent to your state admin${attachments.length ? ' with all evidence' : ''}. Reference: ${id}`);
      setIncidentId('');
      setUploaded([]);
      setAttachments([]);
      setDescription('');
      setSelectedCategory('');
      setSeverity('medium');
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitIncident();
  };

  const toggleMonitoring = () => {
    setLocationError('');
    if (!monitoring) {
      if (!canStart) {
        setLocationError('Accept this assignment and wait for polling-unit location approval before starting a field session.');
        return;
      }
      if (!navigator.geolocation) {
        setLocationError('This browser does not provide geolocation.');
        setLocationMessage('Location is unavailable.');
        return;
      }
      lastLocationSentAt.current = 0;
      monitoringStartedAt.current = Date.now();
      setMonitoringSeconds(0);
      setLocationMessage('Requesting a high-accuracy GPS fix…');
    } else {
      stopRecording();
      monitoringStartedAt.current = null;
      setMonitoringSeconds(0);
      setLocationMessage('Location sharing is off.');
    }
    setMonitoring((active) => !active);
  };

  if (isLoading) {
    const loadingContent = <div className="min-h-[12rem] p-6 text-slate-500">Loading your assigned election and polling unit…</div>;
    if (embedded) return loadingContent;
    return (
      <ObserverLayout title="Live field session" subtitle="OBSERVER OPERATIONS" backTo="/dashboard">
        {loadingContent}
      </ObserverLayout>
    );
  }

  const content = (
      <div className={`mx-auto max-w-5xl space-y-6 ${embedded ? 'rounded-2xl border border-slate-800 bg-slate-950/20 p-4 sm:p-6' : ''}`}>
        {!canStart && (
          <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-amber-200">
            {!assignment
              ? 'No polling-unit assignment is available. Contact your State Admin.'
              : assignment.status !== 'accepted'
                ? 'Accept your assignment before starting a field session.'
                : !assignment.election_schedule_id
                  ? 'This assignment is not linked to a registered election schedule yet.'
                  : 'This field session unlocks after State Admin approval of your polling-unit location.'}
            <Link to={!assignment || assignment.status !== 'accepted' ? '/assignment' : '/register-polling-unit'} className="ml-1 font-bold underline underline-offset-2">
              {!assignment || assignment.status !== 'accepted' ? 'Review polling-unit assignments' : 'Submit location evidence'}
            </Link>
          </div>
        )}

        <section className="grid gap-4">
          <article className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-blue-500/15 p-3 text-blue-300"><MapPin size={20} /></span>
              <div>
                <h2 className="text-lg font-bold">Observer live location</h2>
                <p className="mt-1 text-sm leading-5 text-slate-400">
                  Start a field session to share your device GPS and open the incident reporting panel. Your assigned polling-unit coordinates are never substituted for your live location.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleMonitoring}
              disabled={!canStart}
              className={`mt-5 w-full rounded-xl px-4 py-3 font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${monitoring ? 'bg-slate-700 hover:bg-slate-600' : 'bg-blue-600 hover:bg-blue-500'}`}
            >
              {monitoring ? 'Stop monitoring & sharing GPS' : 'Start monitoring & report incidents'}
            </button>
            <p className={`mt-3 text-sm ${locationError ? 'text-rose-300' : 'text-slate-400'}`} role={locationError ? 'alert' : undefined}>
              {locationError || locationMessage}
            </p>
            {point && (
              <p className="mt-2 break-all font-mono text-xs text-slate-500">
                {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)} · ±{Math.round(point.accuracy)} m
              </p>
            )}
            {!online && <p className="mt-3 text-sm text-amber-300">Offline — live GPS sharing is paused. Incidents and attached evidence will be queued on this device and sent when the connection returns.</p>}
          </article>
        </section>

        {monitoring && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="incident-session-title"
              className="flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
            >
              <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4 sm:px-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-300">Live field session</p>
                  <h2 id="incident-session-title" className="mt-1 text-xl font-bold text-white">Report an incident</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    {assignment?.polling_unit.name ?? 'Assigned polling unit'} · {assignment?.polling_unit.pu_code ?? ''}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-950/40 px-3 py-1.5 font-mono text-sm font-bold text-emerald-200" aria-live="off">
                    <Clock3 size={15} /> {formatElapsedTime(monitoringSeconds)}
                  </span>
                  <button
                    type="button"
                    onClick={toggleMonitoring}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white"
                    aria-label="Stop monitoring and close incident reporting"
                  >
                    <X size={15} /> Stop session
                  </button>
                </div>
              </header>

              <div className="overflow-y-auto p-5 sm:p-6">
                <p className={`mb-4 rounded-xl border p-3 text-sm ${locationError ? 'border-rose-500/30 bg-rose-950/30 text-rose-200' : 'border-slate-700 bg-slate-950/50 text-slate-300'}`} role={locationError ? 'alert' : 'status'}>
                  {locationError || locationMessage}
                  {point && <span className="mt-1 block font-mono text-xs">GPS: {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)} · ±{Math.round(point.accuracy)} m</span>}
                </p>
                <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium text-slate-300">
                Incident category
                <select required value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">
                  <option value="">Select a category</option>
                  {(categories.data ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
                {categories.isError && <span role="alert" className="block text-xs text-rose-300">Incident categories could not be loaded. Refresh and try again.</span>}
              </label>
              <label className="space-y-2 text-sm font-medium text-slate-300">
                Severity
                <select value={severity} onChange={(event) => setSeverity(event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">
                  {['low', 'medium', 'high', 'critical'].map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
                </select>
              </label>
            </div>
            <label className="block space-y-2 text-sm font-medium text-slate-300">
              What happened?
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={5000} rows={3} placeholder="Describe what you observed…" className="w-full resize-y rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white placeholder:text-slate-600" />
            </label>

            <div>
              <p className="mb-3 text-sm font-semibold text-slate-300">Evidence · optional · maximum 20 MB each</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <button type="button" onClick={() => recordingType === 'audio' ? stopRecording() : void startRecording('audio')} disabled={!!recordingType && recordingType !== 'audio'} className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-3 text-sm font-semibold hover:border-blue-400 disabled:opacity-50">
                  {recordingType === 'audio' ? <CircleStop size={17} /> : <Mic size={17} />}
                  {recordingType === 'audio' ? `Stop voice recording (${recordingSeconds}s)` : 'Record voice'}
                </button>
                <button type="button" onClick={() => recordingType === 'video' ? stopRecording() : void startRecording('video')} disabled={!!recordingType && recordingType !== 'video'} className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-3 text-sm font-semibold hover:border-blue-400 disabled:opacity-50">
                  {recordingType === 'video' ? <CircleStop size={17} /> : <Video size={17} />}
                  {recordingType === 'video' ? `Stop video recording (${recordingSeconds}s)` : 'Record short video'}
                </button>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-3 text-sm font-semibold hover:border-blue-400">
                  <Camera size={17} /> Upload image
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { attachImage(event.target.files?.[0]); event.target.value = ''; }} />
                </label>
              </div>
              {recordingType && <button type="button" onClick={stopRecording} className="mt-3 rounded-lg bg-rose-600 px-3 py-2 text-sm font-bold">Stop recording</button>}
              {mediaError && <p role="alert" className="mt-3 text-sm text-rose-300">{mediaError}</p>}
              {attachments.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {attachments.map(({ type, file }) => (
                    <li key={type} className="flex items-center justify-between gap-3 rounded-lg bg-slate-950 px-3 py-2 text-sm text-slate-300">
                      <span>{type} · {file.name} · {formatFileSize(file.size)} {uploaded.includes(type) ? '· uploaded' : ''}</span>
                      <button type="button" aria-label={`Remove ${type}`} onClick={() => { setAttachments((items) => items.filter((item) => item.type !== type)); setUploaded((items) => items.filter((item) => item !== type)); }} className="text-slate-500 hover:text-white">Remove</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {notice && <p role="status" className="break-all rounded-xl border border-emerald-500/20 bg-emerald-950/30 p-3 text-sm text-emerald-200">{notice}</p>}
            {error && <p role="alert" className="break-all rounded-xl border border-rose-500/20 bg-rose-950/30 p-3 text-sm text-rose-200">{error}</p>}
            {incidentId && error && (
              <button type="button" disabled={submitting || !online} onClick={() => void submitIncident()} className="rounded-lg border border-amber-400/30 px-4 py-2 text-sm font-semibold text-amber-200 disabled:opacity-50">
                Retry evidence upload
              </button>
            )}
            {!point && <p className="text-xs text-amber-200">Wait for a GPS fix before sending a report. Incidents include your actual device coordinates.</p>}
            <button type="submit" disabled={!assignment || assignment.status !== 'accepted' || !assignment.polling_unit.is_registered || !user || !point || !selectedCategory || submitting || !!recordingType} className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-4 font-bold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40">
              {submitting ? <LoaderCircle size={18} className="animate-spin" /> : <AlertTriangle size={18} />}
              {submitting ? 'Sending incident and evidence…' : incidentId ? 'Retry evidence upload' : 'Send incident and continue monitoring'}
            </button>
                </form>
              </div>
            </section>
          </div>
        )}
      </div>
  );

  return embedded ? content : (
    <ObserverLayout title="Live field session" subtitle="OBSERVER OPERATIONS" backTo="/dashboard">
      {content}
    </ObserverLayout>
  );
};

export default ElectionMonitoring;
