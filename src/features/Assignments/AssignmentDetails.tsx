import React, { useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Building, CalendarDays, CheckCircle2, Crosshair, LocateFixed, MapPin, Users } from 'lucide-react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useMyAssignment } from './useMyAssignment';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { formatDateTime } from '../../utils/formatting';
import api from '../../api';

type MapCoordinate = [number, number];

const AssignmentMapViewport: React.FC<{ points: MapCoordinate[] }> = ({ points }) => {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    let bounds = L.latLngBounds(points).pad(0.2);
    if (points.length === 1) {
      const [lat, lng] = points[0];
      bounds = L.latLngBounds([lat - 0.18, lng - 0.18], [lat + 0.18, lng + 0.18]);
    }
    map.setMaxBounds(bounds);
    map.options.maxBoundsViscosity = 1;
    if (points.length === 1) {
      map.setView(points[0], 12);
    } else if (points.length > 1) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 11 });
    }
  }, [map, points]);
  return null;
};

export const AssignmentDetails: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedAssignmentId = Number(searchParams.get('assignment'));
  const hasRequestedAssignment = Number.isSafeInteger(requestedAssignmentId) && requestedAssignmentId > 0;
  const { assignment: defaultAssignment, assignments, selectAssignment, isLoading, isOfflineCopy, refresh } = useMyAssignment();
  const requestedAssignment = hasRequestedAssignment
    ? assignments.find((item) => item.id === requestedAssignmentId) ?? null
    : null;
  const assignment = hasRequestedAssignment ? requestedAssignment : defaultAssignment;
  const requestedAssignmentUnavailable = hasRequestedAssignment && !requestedAssignment && !isLoading;

  useEffect(() => {
    if (requestedAssignment && defaultAssignment?.id !== requestedAssignment.id) {
      selectAssignment(requestedAssignment.id);
    }
  }, [defaultAssignment?.id, requestedAssignment, selectAssignment]);

  const responseMutation = useMutation({
    mutationFn: (response: 'accept' | 'decline') => api.post(`/assignments/${assignment?.id}/respond`, { response }),
    onSuccess: () => { void refresh(); },
  });

  if (isLoading) {
    return (
      <ObserverLayout title="Polling Units" subtitle="ELECTION ASSIGNMENTS" backTo="/dashboard">
        <div className="flex h-64 items-center justify-center text-slate-400">
          Loading assignment details…
        </div>
      </ObserverLayout>
    );
  }

  if (!assignment) {
    return (
      <ObserverLayout
        title="Polling Units"
        subtitle="ELECTION ASSIGNMENTS"
        backTo="/dashboard"
        onRefresh={() => void refresh()}
      >
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center shadow-lg">
          <Users size={42} className="mx-auto mb-3 text-slate-500" />
          <h2 className="text-lg font-bold text-white">No polling unit assignments yet</h2>
          <p className="mt-1 text-sm text-slate-400">
            {requestedAssignmentUnavailable
              ? 'This assignment is not available to your account. Refresh to see your current assignments.'
              : 'Your State Administrator will assign an election and polling unit to your account.'}
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-sm font-bold text-white transition-colors"
          >
            <Crosshair size={16} /> Refresh assignments
          </button>
        </div>
      </ObserverLayout>
    );
  }

  const pu = assignment.polling_unit;
  const hasCoordinates = pu.latitude !== null && pu.longitude !== null;
  const assignedMapPoints = useMemo<MapCoordinate[]>(() => assignments.flatMap((item) => {
    const latitude = Number(item.polling_unit.latitude);
    const longitude = Number(item.polling_unit.longitude);
    return item.polling_unit.latitude !== null && item.polling_unit.longitude !== null
      && Number.isFinite(latitude) && Number.isFinite(longitude)
      ? [[latitude, longitude]]
      : [];
  }), [assignments]);

  return (
    <ObserverLayout
      title={pu.name}
      subtitle="MY POLLING UNIT ASSIGNMENT"
      backTo="/dashboard"
      onRefresh={() => void refresh()}
      isRefreshing={isLoading}
    >
      <div className="mx-auto max-w-3xl space-y-5">
        {isOfflineCopy && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-xs font-medium text-amber-200">
            Showing your last synchronized assignment from encrypted offline storage.
          </div>
        )}

        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-bold text-white">All assigned polling units</h2>
            <p className="mt-1 text-sm text-slate-400">Choose the election assignment you are working on. Check-in and monitoring use the selected assignment.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {assignments.map((item) => {
              const active = item.id === assignment.id;
              const schedule = item.election_schedule;
              const electionName = schedule?.title ?? schedule?.election?.name ?? 'Assigned election';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    selectAssignment(item.id);
                    navigate(`/assignment?assignment=${item.id}`);
                  }}
                  aria-pressed={active}
                  className={`rounded-xl border p-4 text-left transition ${active ? 'border-blue-500 bg-blue-950/40 ring-1 ring-blue-500/40' : 'border-slate-700 bg-slate-900/70 hover:border-slate-500'}`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold uppercase tracking-wider text-sky-300">{electionName}</span>
                      <span className="mt-1 block truncate font-bold text-white">{item.polling_unit.name}</span>
                      <span className="mt-1 block text-xs text-slate-400">{item.polling_unit.pu_code} · {new Date(schedule?.starts_at ?? item.election_date).toLocaleDateString()}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${item.status === 'accepted' ? 'bg-emerald-950 text-emerald-200' : item.status === 'declined' ? 'bg-rose-950 text-rose-200' : 'bg-amber-950 text-amber-200'}`}>
                      {item.status?.replaceAll('_', ' ') ?? 'pending'}
                    </span>
                  </span>
                  <span className="mt-3 flex items-center gap-1 text-xs text-slate-400"><CalendarDays size={13} />{schedule?.election?.type ?? 'Election schedule'}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-900/70 shadow-lg">
          <div className="p-4 sm:p-5">
            <h2 className="font-bold text-white">Your assigned area</h2>
            <p className="mt-1 text-sm text-slate-400">This map contains only polling units assigned to your observer account.</p>
          </div>
          {assignedMapPoints.length > 0 ? (
            <div className="h-64 border-t border-slate-700 sm:h-80">
              <MapContainer center={assignedMapPoints[0]} zoom={assignedMapPoints.length === 1 ? 12 : 7} scrollWheelZoom maxBoundsViscosity={1} className="h-full w-full">
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
                <AssignmentMapViewport points={assignedMapPoints} />
                {assignments.map((item) => {
                  const latitude = Number(item.polling_unit.latitude);
                  const longitude = Number(item.polling_unit.longitude);
                  if (item.polling_unit.latitude === null || item.polling_unit.longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
                  const selected = item.id === assignment.id;
                  return (
                    <CircleMarker
                      key={`assigned-pu-${item.id}`}
                      center={[latitude, longitude]}
                      radius={selected ? 8 : 6}
                      pathOptions={{ color: selected ? '#1d4ed8' : '#059669', fillColor: selected ? '#3b82f6' : '#10b981', fillOpacity: 0.9, weight: 2 }}
                    >
                      <Popup>
                        <strong>{item.polling_unit.name}</strong><br />
                        {item.election_schedule?.title ?? item.election_schedule?.election?.name ?? 'Assigned election'}<br />
                        {item.polling_unit.ward?.lga?.name ?? 'LGA unavailable'}
                      </Popup>
                    </CircleMarker>
                  );
                })}
              </MapContainer>
            </div>
          ) : (
            <div className="border-t border-slate-700 px-4 py-8 text-center text-sm text-amber-200">
              Your assignments do not have approved map coordinates yet. The locations will appear after the State Admin verifies them.
            </div>
          )}
        </section>

        {assignment.status === 'pending_confirmation' && (
          <section className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-amber-100">
            <h2 className="font-bold">Assignment needs your response</h2>
            <p className="mt-1 text-sm">Accept this election and polling unit before you can verify its location or report an incident.</p>
            <div className="mt-3 flex gap-2">
              <button disabled={responseMutation.isPending} onClick={() => responseMutation.mutate('accept')} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white">Accept assignment</button>
              <button disabled={responseMutation.isPending} onClick={() => responseMutation.mutate('decline')} className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-bold text-white">Decline</button>
            </div>
          </section>
        )}

        {/* Polling Unit Identity Card */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-lg space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/15 border border-blue-500/30 text-sky-400">
                <Building size={20} />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-sky-400">Assigned Polling Unit</p>
                <h2 className="text-xl font-bold text-white mt-0.5">{pu.name}</h2>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                hasCoordinates
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
              }`}
            >
              {hasCoordinates ? <CheckCircle2 size={13} /> : <Crosshair size={13} />}
              {hasCoordinates ? 'Coordinates Verified' : 'Awaiting Ground Pin'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-800 text-sm">
            <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">INEC PU Code</span>
              <span className="font-mono font-bold text-white mt-1 block">{pu.pu_code}</span>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">Election Date</span>
              <span className="font-semibold text-white mt-1 block">{formatDateTime(assignment.election_date)}</span>
            </div>
          </div>
        </section>

        {/* Coordinates Card */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-lg">
          <div className="flex items-center gap-2 mb-3">
            <MapPin size={17} className={hasCoordinates ? 'text-emerald-400' : 'text-amber-400'} />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">GPS Coordinates</h3>
          </div>
          {hasCoordinates ? (
            <p className="font-mono text-base font-bold text-emerald-300">
              {pu.latitude!.toFixed(6)}, {pu.longitude!.toFixed(6)}
            </p>
          ) : (
            <p className="text-sm text-amber-200">
              No verified GPS coordinates recorded yet. Capture the on-site GPS fix and photo so your state administrator can approve this polling unit.
            </p>
          )}
        </section>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => navigate(`/register-polling-unit?pu=${pu.id}`)}
            disabled={assignment.status !== 'accepted'}
            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-blue-950/50 transition-colors"
          >
            <Crosshair size={18} />
            {hasCoordinates ? 'Update / Re-verify Location' : 'Verify Location & Upload Photo'}
          </button>

          {hasCoordinates ? (
            <button
              type="button"
              onClick={() => navigate('/checkin')}
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-emerald-950/50 transition-colors"
            >
              <LocateFixed size={18} />
              Proceed to Check-In
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate(`/register-polling-unit?pu=${pu.id}`)}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-5 py-4 text-sm font-bold text-white transition-colors"
            >
              <LocateFixed size={18} />
              Verify Location First
            </button>
          )}
        </div>
      </div>
    </ObserverLayout>
  );
};
