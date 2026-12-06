import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowRight, Crosshair, LocateFixed, Map as MapIcon, MapPin, Search, Share2, StopCircle, TableProperties } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { calculateDistance } from '../../hooks/useGeolocation';
import { useMyAssignment } from '../Assignments/useMyAssignment';
import { useAuthStore } from '../../store/useAuthStore';
import { getObserverPreferences } from './observerPreferences';
import type { ObserverAssignment } from '../../storage/db';

type Point = { latitude: number; longitude: number; accuracy: number; capturedAt: number };
type LatLng = [number, number];
const NIGERIA_CENTER: LatLng = [9.08, 8.67];

const observerIcon = L.divIcon({
  className: 'observer-location-marker',
  html: '<div style="width:22px;height:22px;border-radius:50%;background:#2563eb;border:4px solid white;box-shadow:0 1px 8px #1e3a8a99"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const pollingUnitIcon = L.divIcon({
  className: 'assigned-pu-marker',
  html: '<div style="width:30px;height:30px;border-radius:10px;background:#15803d;border:3px solid white;box-shadow:0 1px 8px #14532d99;display:grid;place-items:center;color:white;font-weight:800">P</div>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

function MapFocus({ pointRef, target, recenterKey }: {
  pointRef: React.MutableRefObject<Point | null>;
  target: LatLng | null;
  recenterKey: number;
}) {
  const map = useMap();
  useEffect(() => {
    const point = pointRef.current ? [pointRef.current.latitude, pointRef.current.longitude] as LatLng : null;
    if (point && target) {
      map.fitBounds(L.latLngBounds([point, target]), { padding: [40, 40], maxZoom: 16 });
    } else {
      const center = point ?? target;
      if (center) map.setView(center, 15);
    }
  }, [map, pointRef, target, recenterKey]);
  return null;
}

function unitPlace(assignment: ObserverAssignment): string {
  const unit = assignment.polling_unit;
  return [unit.ward?.name, unit.ward?.lga?.name, unit.ward?.lga?.state?.name].filter(Boolean).join(' · ');
}

function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(2)} km`;
}

export const ObserverMapPage: React.FC = () => {
  const navigate = useNavigate();
  const userId = useAuthStore((state) => state.user?.id);
  const { assignment, assignments, selectAssignment } = useMyAssignment();
  const [query, setQuery] = useState('');
  const [listView, setListView] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [point, setPoint] = useState<Point | null>(null);
  const [trail, setTrail] = useState<LatLng[]>([]);
  const [recenterKey, setRecenterKey] = useState(0);
  const [error, setError] = useState('');
  const [trailEnabled, setTrailEnabled] = useState(false);
  const watchId = useRef<number | null>(null);
  const pointRef = useRef<Point | null>(null);

  useEffect(() => {
    if (!userId) return;
    const timer = window.setTimeout(() => {
      try {
        setTrailEnabled(getObserverPreferences(userId).keepLocalMovementTrail);
      } catch (preferenceError) {
        setError(preferenceError instanceof Error ? preferenceError.message : 'Map privacy settings could not be loaded.');
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [userId]);

  useEffect(() => () => {
    if (watchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId.current);
    }
  }, []);

  const target: LatLng | null = assignment?.polling_unit.latitude != null && assignment.polling_unit.longitude != null
    ? [assignment.polling_unit.latitude, assignment.polling_unit.longitude]
    : null;
  const current: LatLng | null = point ? [point.latitude, point.longitude] : null;
  const distance = point && target
    ? calculateDistance(point.latitude, point.longitude, target[0], target[1])
    : null;
  const filteredAssignments = useMemo(() => {
    const term = query.trim().toLowerCase();
    return assignments.filter((item) => {
      const unit = item.polling_unit;
      const text = `${unit.name} ${unit.pu_code} ${unitPlace(item)}`.toLowerCase();
      return !term || text.includes(term);
    });
  }, [assignments, query]);

  const startTracking = () => {
    setError('');
    if (!navigator.geolocation) {
      setError('This device does not provide location services.');
      return;
    }
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    setSharing(true);
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        const next: Point = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          capturedAt: position.timestamp,
        };
        const isFirstFix = pointRef.current === null;
        pointRef.current = next;
        setPoint(next);
        if (isFirstFix) setRecenterKey((value) => value + 1);
        if (trailEnabled) {
          setTrail((existing) => {
            const last = existing[existing.length - 1];
            if (last && calculateDistance(last[0], last[1], next.latitude, next.longitude) < 10) return existing;
            return [...existing.slice(-99), [next.latitude, next.longitude]];
          });
        }
      },
      (geoError) => {
        setSharing(false);
        if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
        setError(geoError.code === geoError.PERMISSION_DENIED
          ? 'Location permission is off. Allow it in your browser settings, then try again.'
          : `Unable to get a GPS fix: ${geoError.message}`);
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );
  };

  const stopTracking = () => {
    if (watchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setSharing(false);
    setTrail([]);
  };

  const chooseAssignment = (item: ObserverAssignment) => {
    if (!selectAssignment(item.id)) {
      setError('That assignment is no longer available. Refresh the page and try again.');
      return;
    }
    setError('');
  };

  return (
    <ObserverLayout title="Service map" subtitle="YOUR LOCATION · ASSIGNED UNITS">
      <div className="space-y-4">
        <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Polling-unit finder</p>
            <h2 className="mt-1 text-xl font-black">Find your assigned polling unit</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Distance is straight-line GPS distance, not road travel distance.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setListView((value) => !value)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold dark:border-slate-700 dark:bg-slate-900">
              {listView ? <MapIcon size={16} /> : <TableProperties size={16} />}{listView ? 'Map view' : 'List view'}
            </button>
            <button type="button" onClick={() => navigate('/election-monitoring')} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-3 text-sm font-bold text-white hover:bg-blue-800">
              <Share2 size={16} /> Start field session
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <label htmlFor="assigned-unit-search" className="mb-2 block text-sm font-bold">Search your assigned units</label>
          <div className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input id="assigned-unit-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by polling-unit name, code, ward or LGA" className="min-h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-400" />
          </div>
          <p className="mt-2 text-xs text-slate-500">Search is limited to assignments available to your account.</p>
        </section>

        {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">{error}</p>}

        {!assignment && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            No assigned polling unit is available to show. Open <button type="button" onClick={() => navigate('/observer/elections')} className="font-bold text-blue-700 underline dark:text-blue-300">Elections & assignments</button> or contact your State Admin.
          </div>
        )}
        {assignment && !target && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100">
            Approved polling-unit coordinates are not available yet, so the map cannot show a verified destination or calculate a distance. Submit location evidence for State Admin review.
            <button type="button" onClick={() => navigate('/register-polling-unit')} className="ml-1 font-bold underline underline-offset-2">Submit location evidence</button>
          </div>
        )}

        {assignment && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              {listView ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAssignments.map((item) => (
                    <button key={item.id} type="button" onClick={() => chooseAssignment(item)} className={`flex min-h-16 w-full items-center justify-between gap-3 p-4 text-left ${item.id === assignment.id ? 'bg-blue-50 dark:bg-blue-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                      <span className="min-w-0">
                        <strong className="block truncate">{item.polling_unit.name}</strong>
                        <span className="mt-1 block truncate text-xs text-slate-500">{item.polling_unit.pu_code} · {unitPlace(item) || 'Area unavailable'}</span>
                      </span>
                      {item.id === assignment.id && <span className="shrink-0 rounded-full bg-blue-700 px-2.5 py-1 text-xs font-bold text-white">Selected</span>}
                    </button>
                  ))}
                  {filteredAssignments.length === 0 && <p className="p-5 text-sm text-slate-500">No assigned polling units match this search.</p>}
                </div>
              ) : (
                <div className="relative h-[52vh] min-h-80">
                  <MapContainer center={current ?? target ?? NIGERIA_CENTER} zoom={14} scrollWheelZoom className="h-full w-full">
                    <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
                    <MapFocus pointRef={pointRef} target={target} recenterKey={recenterKey} />
                    {target && <Marker position={target} icon={pollingUnitIcon}><Popup><strong>{assignment.polling_unit.name}</strong><br />{assignment.polling_unit.pu_code}<br />Approved polling-unit location</Popup></Marker>}
                    {current && <><Marker position={current} icon={observerIcon}><Popup>{sharing ? 'Your live location' : 'Your last location (not updating)'}<br />Accuracy ±{Math.round(point?.accuracy ?? 0)} m</Popup></Marker><Circle center={current} radius={point?.accuracy ?? 0} pathOptions={{ color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 0.12 }} /></>}
                    {current && target && <Polyline positions={[current, target]} pathOptions={{ color: '#475569', dashArray: '6 8', weight: 3 }} />}
                    {trailEnabled && trail.length > 1 && <Polyline positions={trail} pathOptions={{ color: '#7c3aed', weight: 3, opacity: 0.8 }} />}
                  </MapContainer>
                  <div className="absolute left-3 top-3 z-[1000] rounded-xl bg-white/95 p-3 text-xs shadow dark:bg-slate-900/95">
                    <p className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-blue-600" /> Your device</p>
                    <p className="mt-2 flex items-center gap-2"><span className="h-3 w-3 rounded bg-emerald-700" /> Assigned polling unit</p>
                    {trailEnabled && <p className="mt-2 flex items-center gap-2"><span className="h-1 w-3 bg-violet-600" /> Your on-device trail</p>}
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-3 dark:border-slate-800">
                <p className="text-xs text-slate-500">Map tiles require an internet connection.</p>
                {current && (
                  <button type="button" onClick={() => setRecenterKey((value) => value + 1)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-bold dark:border-slate-700">
                    <Crosshair size={15} /> Recenter map
                  </button>
                )}
              </div>
            </section>

            <aside className="space-y-3">
              <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Selected polling unit</p>
                    <h3 className="mt-1 font-black">{assignment.polling_unit.name}</h3>
                    <p className="mt-1 font-mono text-xs text-slate-500">{assignment.polling_unit.pu_code}</p>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{unitPlace(assignment) || 'Area details unavailable'}</p>
                  </div>
                  <MapPin size={19} className="text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                </div>
                <div className="mt-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                  <p className="text-xs font-semibold text-slate-500">Straight-line distance</p>
                  <p className="mt-1 text-2xl font-black">{distance === null ? '—' : formatDistance(distance)}</p>
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">
                  {point
                    ? `${sharing ? 'Live fix' : 'Last fix (not live)'} · device accuracy ±${Math.round(point.accuracy)} m · updated ${new Date(point.capturedAt).toLocaleTimeString()}`
                    : 'Start location on this screen to calculate distance from your device.'}
                </p>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="font-bold">Your location</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {sharing ? 'Location is being read on this device while the map is open.' : 'Location is off. Start only when you need a live distance.'}
                </p>
                <button type="button" onClick={sharing ? stopTracking : startTracking} className={`mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white ${sharing ? 'bg-rose-700 hover:bg-rose-800' : 'bg-blue-700 hover:bg-blue-800'}`}>
                  {sharing ? <StopCircle size={17} /> : <LocateFixed size={17} />}
                  {sharing ? 'Stop location' : 'Use my current location'}
                </button>
                <p className="mt-2 text-xs text-slate-500">This map reading is local to this screen. To share location with your State Admin, start an election field session.</p>
              </section>

              <button type="button" onClick={() => navigate('/checkin')} disabled={assignment.status !== 'accepted' || !assignment.polling_unit.is_registered || !target} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
                <ArrowRight size={17} /> Go to Check-In
              </button>
              {assignment.status !== 'accepted' && <p className="text-xs text-amber-800 dark:text-amber-300">Accept the assignment before checking in.</p>}
              {assignment.status === 'accepted' && !assignment.polling_unit.is_registered && <p className="text-xs text-amber-800 dark:text-amber-300">Check-in unlocks after State Admin approval of the polling-unit location.</p>}
            </aside>
          </div>
        )}
      </div>
    </ObserverLayout>
  );
};
