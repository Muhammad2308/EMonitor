import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Building, CheckCircle2, Crosshair, LocateFixed, MapPin, Radio, Users } from 'lucide-react';
import { useMyAssignment } from './useMyAssignment';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { formatDateTime } from '../../utils/formatting';
import api from '../../api';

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
      <ObserverLayout title="My Assignment" subtitle="POLLING UNIT BRIEF" backTo="/dashboard">
        <div className="flex h-64 items-center justify-center text-slate-400">
          Loading assignment details…
        </div>
      </ObserverLayout>
    );
  }

  if (!assignment) {
    return (
      <ObserverLayout
        title="My Assignment"
        subtitle="POLLING UNIT BRIEF"
        backTo="/dashboard"
        onRefresh={() => void refresh()}
      >
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center shadow-lg">
          <Users size={42} className="mx-auto mb-3 text-slate-500" />
          <h2 className="text-lg font-bold text-white">No Active Assignment Found</h2>
          <p className="mt-1 text-sm text-slate-400">
            {requestedAssignmentUnavailable
              ? 'This assignment is not available to your account. Choose one of your current assignments instead.'
              : 'Contact your State Administrator to assign you to an election and polling unit.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/observer/elections')}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-sm font-bold text-white transition-colors"
          >
            <Crosshair size={16} /> View assignments
          </button>
        </div>
      </ObserverLayout>
    );
  }

  const pu = assignment.polling_unit;
  const hasCoordinates = pu.latitude !== null && pu.longitude !== null;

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
              Proceed to On-Site Check-In
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/election-monitoring')}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-5 py-4 text-sm font-bold text-white transition-colors"
            >
              <Radio size={18} />
              Start Live Monitoring
            </button>
          )}
        </div>
      </div>
    </ObserverLayout>
  );
};
