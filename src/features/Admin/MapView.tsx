import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import AdminLayout from '../../components/Layout/AdminLayout';
import { gisAPI, type MapIncident, type MapObserver, type MapPollingUnit } from './api';
import { useAuthStore } from '../../store/useAuthStore';

const severityColor: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#eab308',
  low: '#9ca3af',
};

const NIGERIA_CENTER: [number, number] = [9.082, 8.6753];

type Coordinate = [number, number];

function toCoordinate(latitude: unknown, longitude: unknown): Coordinate | null {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined || latitude === '' || longitude === '') return null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? [lat, lng]
    : null;
}

const ScopedMapViewport: React.FC<{
  points: Coordinate[];
  ready: boolean;
  stateAdmin: boolean;
}> = ({ points, ready, stateAdmin }) => {
  const map = useMap();

  useEffect(() => {
    if (!ready) return;
    if (points.length === 0) {
      map.setMaxBounds(L.latLngBounds([[-90, -180], [90, 180]]));
      map.setView(NIGERIA_CENTER, 6);
      return;
    }
    const scopeBounds = L.latLngBounds(points).pad(stateAdmin ? 0.35 : 0.2);
    map.setMaxBounds(scopeBounds);
    map.options.maxBoundsViscosity = 1;
    if (points.length === 1) {
      const [lat, lng] = points[0];
      const padding = stateAdmin ? 0.55 : 0.18;
      const singlePointBounds = L.latLngBounds(
        [lat - padding, lng - padding],
        [lat + padding, lng + padding],
      );
      map.setMaxBounds(singlePointBounds);
      map.setView(points[0], stateAdmin ? 11 : 9);
      return;
    }
    map.fitBounds(scopeBounds, {
      padding: [36, 36],
      maxZoom: stateAdmin ? 12 : 9,
    });
  }, [map, points, ready, stateAdmin]);

  return null;
};

export const MapView: React.FC = () => {
  const [layers, setLayers] = useState({ pollingUnits: true, observers: true, incidents: true });
  const user = useAuthStore((state) => state.user);
  const scopeKey = [user?.id, user?.role_type ?? user?.role, user?.state_id];

  const pollingUnits = useQuery({ queryKey: ['gis', 'polling-units', ...scopeKey], queryFn: gisAPI.pollingUnits, refetchInterval: 60_000 });
  const observers = useQuery({ queryKey: ['gis', 'observers', ...scopeKey], queryFn: gisAPI.observers, refetchInterval: 15_000 });
  const incidents = useQuery({ queryKey: ['gis', 'incidents', ...scopeKey], queryFn: gisAPI.incidents, refetchInterval: 15_000 });

  const points = useMemo(() => [
    ...(pollingUnits.data?.data ?? []).map((unit: MapPollingUnit) => toCoordinate(unit.latitude, unit.longitude)),
    ...(observers.data?.data ?? []).map((observer: MapObserver) => toCoordinate(observer.latitude, observer.longitude)),
    ...(incidents.data?.data ?? []).map((incident: MapIncident) => toCoordinate(incident.latitude, incident.longitude)),
  ].filter((point): point is Coordinate => point !== null), [pollingUnits.data, observers.data, incidents.data]);
  const mapReady = pollingUnits.isSuccess || observers.isSuccess || incidents.isSuccess;
  const isLgaAdmin = (user?.role_type ?? user?.role) === 'state_admin';
  const stateLabel = user?.state_name ?? 'your assigned area';

  const toggle = (key: keyof typeof layers) => setLayers((l) => ({ ...l, [key]: !l[key] }));

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-white sm:text-2xl">
              Live Map
              <span className="rounded bg-green-600 px-2 py-1 align-middle text-xs text-green-100">LIVE</span>
            </h2>
            <p className="text-sm text-gray-400">Showing polling units, observer positions, and open incidents in {stateLabel} and your assigned scope.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <LayerToggle label={`Polling Units (${pollingUnits.data?.data.length ?? 0})`} active={layers.pollingUnits} onClick={() => toggle('pollingUnits')} color="#3b82f6" />
            <LayerToggle label={`Observers (${observers.data?.data.length ?? 0})`} active={layers.observers} onClick={() => toggle('observers')} color="#10b981" />
            <LayerToggle label={`Incidents (${incidents.data?.data.length ?? 0})`} active={layers.incidents} onClick={() => toggle('incidents')} color="#ef4444" />
          </div>
        </div>

        <div className="relative h-[calc(100vh-380px)] min-h-105 overflow-hidden rounded-lg border border-gray-700 sm:h-[calc(100vh-320px)] lg:h-[calc(100vh-260px)]">
          <MapContainer center={NIGERIA_CENTER} zoom={6} maxBoundsViscosity={1} style={{ height: '100%', width: '100%', background: '#111827' }}>
            <ScopedMapViewport points={points} ready={mapReady} stateAdmin={isLgaAdmin} />
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />

            {layers.pollingUnits && pollingUnits.data?.data.map((pu) => (
              <CircleMarker
                key={`pu-${pu.id}`}
                center={[pu.latitude, pu.longitude]}
                radius={5}
                pathOptions={{
                  color: pu.has_coverage ? '#3b82f6' : '#6b7280',
                  fillColor: pu.has_coverage ? '#3b82f6' : '#6b7280',
                  fillOpacity: 0.7,
                }}
              >
                <Popup>
                  <div className="text-sm">
                    <strong>{pu.name}</strong><br />
                    {pu.ward}, {pu.lga}, {pu.state}<br />
                    {pu.has_coverage ? 'Observer checked in' : 'No observer check-in yet'}<br />
                    {pu.open_incidents} open incident{pu.open_incidents === 1 ? '' : 's'}
                  </div>
                </Popup>
              </CircleMarker>
            ))}

            {layers.observers && observers.data?.data.map((obs) => obs.latitude && obs.longitude && (
              <CircleMarker
                key={`obs-${obs.id}`}
                center={[obs.latitude, obs.longitude]}
                radius={7}
                pathOptions={{
                  color: obs.is_online ? '#10b981' : '#6b7280',
                  fillColor: obs.is_online ? '#10b981' : '#6b7280',
                  fillOpacity: 0.9,
                  weight: 2,
                }}
              >
                <Popup>
                  <div className="text-sm">
                    <strong>{obs.name}</strong><br />
                    {obs.polling_unit ?? 'Unassigned'}<br />
                    {obs.is_online ? 'Online · live GPS' : 'Last seen a while ago'}<br />
                    {obs.last_seen_at ? `Location updated ${new Date(obs.last_seen_at).toLocaleString()}` : 'No location timestamp'}
                    <br />{obs.latitude.toFixed(6)}, {obs.longitude.toFixed(6)}
                  </div>
                </Popup>
              </CircleMarker>
            ))}

            {layers.incidents && incidents.data?.data.map((inc) => (
              <CircleMarker
                key={`inc-${inc.id}`}
                center={[inc.latitude, inc.longitude]}
                radius={9}
                pathOptions={{
                  color: severityColor[inc.severity] ?? '#ef4444',
                  fillColor: severityColor[inc.severity] ?? '#ef4444',
                  fillOpacity: 0.5,
                  weight: 2,
                }}
              >
                <Popup>
                  <div className="text-sm">
                    <strong>{inc.category}</strong><br />
                    {inc.polling_unit}<br />
                    Severity: {inc.severity} · Status: {inc.status}
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
          {mapReady && points.length === 0 && (
            <div className="pointer-events-none absolute inset-x-4 top-4 z-[500] mx-auto max-w-md rounded-xl border border-amber-200 bg-white/95 p-3 text-center text-sm font-medium text-amber-950 shadow dark:border-amber-800 dark:bg-slate-950/95 dark:text-amber-100">
              No polling-unit or observer coordinates are available in this scope yet. The map is showing Nigeria’s regional overview.
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
};

const LayerToggle: React.FC<{ label: string; active: boolean; onClick: () => void; color: string }> = ({ label, active, onClick, color }) => (
  <button
    onClick={onClick}
    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 transition-colors duration-150 ${
      active ? 'border-gray-600 bg-gray-800 text-white' : 'border-gray-800 bg-gray-900 text-gray-500'
    }`}
  >
    <span className="w-2.5 h-2.5 rounded-full" style={{ background: active ? color : '#4b5563' }} />
    {label}
  </button>
);

export default MapView;
