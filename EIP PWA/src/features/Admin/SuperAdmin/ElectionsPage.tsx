import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Building2, CalendarDays, CheckCircle2, Clock3, Copy, Eye, EyeOff, KeyRound, Mail, Plus, RefreshCw, Send, ShieldCheck, UserPlus, X } from 'lucide-react';
import api from '../../../api';
import AdminLayout from '../../../components/Layout/AdminLayout';

type ElectionType = {
  id: number;
  name: string;
  type: string;
  scope: 'national' | 'state';
  description: string | null;
};

type ElectionSchedule = {
  id: number;
  election_id: number;
  state_id: number | null;
  title: string;
  starts_at: string;
  ends_at: string;
  accreditation_starts_at: string | null;
  status: string;
  election_name: string;
  election_type: string;
  scope: 'national' | 'state';
  state_name: string | null;
  created_by_name?: string;
};

type StateOption = { id: number; name: string; iso_code: string };
type TenantOption = {
  id: number;
  name: string;
  organisation_id: number;
  organisation_name: string;
  status: 'active' | 'pending_payment';
};
type LgaOption = { id: number; name: string };
type Invitation = {
  id: number;
  name: string;
  email: string;
  user_code?: string;
  status: 'pending' | 'accepted';
  delivery_status: 'pending' | 'sent' | 'failed' | 'bypassed';
  delivery_error: string | null;
  expires_at: string;
  accepted_at: string | null;
  is_expired: boolean;
  email_verified?: boolean;
  must_change_password?: boolean;
  state_name: string;
  lga_name: string;
  tenant_name: string;
  election_schedule_title: string | null;
};

type ProvisionedAdmin = {
  id: number;
  name: string;
  email: string;
  user_code: string;
  role_type: string;
  status: string;
  state_name: string;
  lga_name: string;
  tenant_name: string;
  election_schedule_title: string;
  email_verified: boolean;
  must_change_password: boolean;
  temporary_password?: string;
};

function generateTemporaryPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

type ApiList<T> = { data: T[] };
type ApiItem<T> = { data: T };
type AdminOptions = { states: StateOption[]; tenants: TenantOption[]; lgas: LgaOption[] };

const fieldClass = 'mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-950 dark:disabled:bg-slate-900';
const labelClass = 'block text-sm font-medium text-slate-700 dark:text-slate-300';

function getErrorMessage(error: unknown): string {
  const response = (error as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data;
  const firstValidationMessage = response?.errors ? Object.values(response.errors)[0]?.[0] : undefined;
  return firstValidationMessage || response?.message || 'The request could not be completed. Please try again.';
}

function formatDate(value: string | null, timeZone?: string): string {
  if (!value) return 'Not set';
  const normalized = value.replace(' ', 'T');
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized);
  const date = new Date(hasTimezone ? normalized : `${normalized}Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
}

function toUtcDateTime(value: string): string {
  return new Date(value).toISOString().slice(0, 19).replace('T', ' ');
}

export const ElectionsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [electionId, setElectionId] = useState('');
  const [stateId, setStateId] = useState('');
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [accreditationStartsAt, setAccreditationStartsAt] = useState('');
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [inviteStateId, setInviteStateId] = useState('');
  const [inviteTenantId, setInviteTenantId] = useState('');
  const [inviteLgaId, setInviteLgaId] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [provisionMode, setProvisionMode] = useState<'direct' | 'email'>('direct');
  const [invitePassword, setInvitePassword] = useState('');
  const [showInvitePassword, setShowInvitePassword] = useState(false);
  const [provisionedAdmin, setProvisionedAdmin] = useState<ProvisionedAdmin | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [scheduleError, setScheduleError] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [deliveryWarning, setDeliveryWarning] = useState('');
  const [organisationModalOpen, setOrganisationModalOpen] = useState(false);
  const [organisationName, setOrganisationName] = useState('');
  const [organisationShortCode, setOrganisationShortCode] = useState('');
  const [organisationType, setOrganisationType] = useState<'political_party' | 'neutral'>('political_party');
  const [neutralCategory, setNeutralCategory] = useState('');
  const [organisationError, setOrganisationError] = useState('');

  const catalogQuery = useQuery({
    queryKey: ['super-admin', 'election-catalog'],
    queryFn: () => api.get<ApiList<ElectionType>>('/elections/catalog'),
  });
  const schedulesQuery = useQuery({
    queryKey: ['super-admin', 'election-schedules'],
    queryFn: () => api.get<ApiList<ElectionSchedule>>('/elections/schedules'),
  });
  const statesQuery = useQuery({
    queryKey: ['super-admin', 'election-admin-options', 'states'],
    queryFn: () => api.get<ApiItem<AdminOptions>>('/elections/admin-options'),
  });

  const [nowMs, setNowMs] = useState(() => Date.now());
  const catalog = catalogQuery.data?.data ?? [];
  const schedules = schedulesQuery.data?.data ?? [];
  const states = statesQuery.data?.data.states ?? [];
  const selectedElection = catalog.find((item) => String(item.id) === electionId);
  const selectedSchedule = schedules.find((item) => String(item.id) === selectedScheduleId);
  const startsAtTime = startsAt ? new Date(startsAt).getTime() : NaN;
  const endsAtTime = endsAt ? new Date(endsAt).getTime() : NaN;
  const accreditationTime = accreditationStartsAt ? new Date(accreditationStartsAt).getTime() : NaN;
  const scheduleReady = Boolean(
    selectedElection && scheduleTitle.trim() && startsAt && endsAt &&
    (selectedElection.scope !== 'state' || stateId) &&
    Number.isFinite(startsAtTime) && Number.isFinite(endsAtTime) &&
    startsAtTime > nowMs && endsAtTime > startsAtTime &&
    (!accreditationStartsAt || (Number.isFinite(accreditationTime) && accreditationTime <= startsAtTime))
  );

  const invitationStateId = selectedSchedule?.state_id
    ? String(selectedSchedule.state_id)
    : inviteStateId;

  const optionsQuery = useQuery({
    queryKey: ['super-admin', 'election-admin-options', invitationStateId],
    queryFn: () => api.get<ApiItem<AdminOptions>>(`/elections/admin-options?state_id=${invitationStateId}`),
    enabled: Boolean(invitationStateId),
  });
  const tenants = optionsQuery.data?.data.tenants ?? [];
  const lgas = optionsQuery.data?.data.lgas ?? [];

  const invitationsQuery = useQuery({
    queryKey: ['super-admin', 'state-admin-invitations', selectedScheduleId],
    queryFn: () => api.get<ApiList<Invitation>>(
      selectedScheduleId
        ? `/elections/state-admin-invitations?election_schedule_id=${selectedScheduleId}`
        : '/elections/state-admin-invitations'
    ),
  });
  const invitations = invitationsQuery.data?.data ?? [];
  const pendingCount = invitations.filter((invitation) => invitation.status === 'pending').length;

  const scheduleMutation = useMutation({
    mutationFn: (payload: Record<string, string | number | null>) =>
      api.post<ApiItem<ElectionSchedule>>('/elections/schedules', payload),
    onSuccess: async (response) => {
      setScheduleError('');
      setFeedback('Election schedule registered. You can now invite an LGA-scoped State Administrator.');
      setSelectedScheduleId(String(response.data.id));
      await queryClient.invalidateQueries({ queryKey: ['super-admin', 'election-schedules'] });
    },
    onError: (error) => setScheduleError(getErrorMessage(error)),
  });

  const inviteMutation = useMutation({
    mutationFn: (payload: Record<string, string | number>) =>
      api.post<ApiItem<{ delivery_status: string; delivery_error: string | null }>>(
        '/elections/state-admin-invitations',
        payload
      ),
    onSuccess: async (response) => {
      const deploymentPending = tenants.find((tenant) => String(tenant.id) === inviteTenantId)?.status === 'pending_payment';
      setInviteError('');
      setInviteName('');
      setInviteEmail('');
      setInviteTenantId('');
      setInviteLgaId('');
      const deliveryStatus = response.data.delivery_status;
      setDeliveryWarning(deliveryStatus === 'sent' ? '' : response.data.delivery_error || 'Email delivery failed. Retry after checking mail settings.');
      setFeedback(deliveryStatus === 'sent'
        ? `Invitation sent. The account stays pending until the recipient accepts the link and verifies their email.${deploymentPending ? ' Organization payment/verification is still pending; that status is unchanged.' : ''}`
        : `Invitation saved, but delivery failed. Use Retry email after correcting mail settings.${deploymentPending ? ' Organization payment/verification is still pending; that status is unchanged.' : ''}`);
      await queryClient.invalidateQueries({ queryKey: ['super-admin', 'state-admin-invitations'] });
    },
    onError: (error) => setInviteError(getErrorMessage(error)),
  });

  const provisionMutation = useMutation({
    mutationFn: (payload: Record<string, string | number>) =>
      api.post<ApiItem<ProvisionedAdmin>>('/elections/state-admins', payload),
    onSuccess: async (response, variables) => {
      const deploymentPending = tenants.find((tenant) => String(tenant.id) === inviteTenantId)?.status === 'pending_payment';
      setInviteError('');
      setDeliveryWarning('');
      setCopiedCreds(false);
      setProvisionedAdmin({
        ...response.data,
        temporary_password: String(variables.password),
      });
      setInviteName('');
      setInviteEmail('');
      setInvitePassword('');
      setInviteTenantId('');
      setInviteLgaId('');
      setFeedback(
        `State Administrator ${response.data.name} is active and assigned to ${response.data.lga_name} (${response.data.election_schedule_title}). Email verification was bypassed; share the temporary password below.${deploymentPending ? ' Organization payment/verification remains pending.' : ''}`
      );
      await queryClient.invalidateQueries({ queryKey: ['super-admin', 'state-admin-invitations'] });
    },
    onError: (error) => setInviteError(getErrorMessage(error)),
  });

  const organisationMutation = useMutation({
    mutationFn: (payload: Record<string, string | number>) =>
      api.post<ApiItem<TenantOption>>('/elections/organisation-deployments', payload),
    onSuccess: async ({ data }) => {
      setOrganisationError('');
      setOrganisationModalOpen(false);
      setOrganisationName('');
      setOrganisationShortCode('');
      setOrganisationType('political_party');
      setNeutralCategory('');
      setInviteTenantId(String(data.id));
      setFeedback(`${data.organisation_name} was created. Its state deployment is pending licence payment.`);
      await queryClient.invalidateQueries({ queryKey: ['super-admin', 'election-admin-options', invitationStateId] });
    },
    onError: (error) => setOrganisationError(getErrorMessage(error)),
  });

  const resendMutation = useMutation({
    mutationFn: (invitationId: number) =>
      api.post<ApiItem<{ delivery_status: string; delivery_error: string | null }>>(
        `/elections/state-admin-invitations/${invitationId}/resend`
      ),
    onSuccess: async (response) => {
      const deliveryStatus = response.data.delivery_status;
      setDeliveryWarning(deliveryStatus === 'sent' ? '' : response.data.delivery_error || 'Email delivery failed.');
      setFeedback(deliveryStatus === 'sent' ? 'A fresh invitation link was sent.' : 'The invitation link was renewed, but email delivery failed.');
      await queryClient.invalidateQueries({ queryKey: ['super-admin', 'state-admin-invitations'] });
    },
    onError: (error) => setInviteError(getErrorMessage(error)),
  });

  const onScheduleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setScheduleError('');
    setFeedback('');
    if (!selectedElection || !startsAt || !endsAt) {
      setScheduleError('Choose an election and enter its polling start and end times.');
      return;
    }
    if (accreditationStartsAt && new Date(accreditationStartsAt).getTime() > new Date(startsAt).getTime()) {
      setScheduleError('Accreditation must start at or before polling starts.');
      return;
    }

    scheduleMutation.mutate({
      election_id: selectedElection.id,
      state_id: selectedElection.scope === 'state' ? Number(stateId) : null,
      title: scheduleTitle.trim(),
      starts_at: toUtcDateTime(startsAt),
      ends_at: toUtcDateTime(endsAt),
      accreditation_starts_at: accreditationStartsAt ? toUtcDateTime(accreditationStartsAt) : null,
    });
  };

  const onInviteSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setInviteError('');
    setDeliveryWarning('');
    setFeedback('');
    setProvisionedAdmin(null);
    if (!selectedSchedule || !invitationStateId || !inviteTenantId || !inviteLgaId) {
      setInviteError('Select an election schedule, state, organization deployment, and LGA.');
      return;
    }

    if (provisionMode === 'direct') {
      if (invitePassword.length < 8) {
        setInviteError('Temporary password must be at least 8 characters.');
        return;
      }
      provisionMutation.mutate({
        election_schedule_id: selectedSchedule.id,
        state_id: Number(invitationStateId),
        tenant_id: Number(inviteTenantId),
        lga_id: Number(inviteLgaId),
        name: inviteName.trim(),
        email: inviteEmail.trim(),
        password: invitePassword,
      });
      return;
    }

    inviteMutation.mutate({
      election_schedule_id: selectedSchedule.id,
      state_id: Number(invitationStateId),
      tenant_id: Number(inviteTenantId),
      lga_id: Number(inviteLgaId),
      name: inviteName.trim(),
      email: inviteEmail.trim(),
    });
  };

  const onOrganisationSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOrganisationError('');
    if (!selectedSchedule || !invitationStateId) {
      setOrganisationError('Select an election schedule and state first.');
      return;
    }
    organisationMutation.mutate({
      name: organisationName.trim(),
      short_code: organisationShortCode.trim().toUpperCase(),
      type: organisationType,
      ...(organisationType === 'neutral' ? { neutral_category: neutralCategory } : {}),
      state_id: Number(invitationStateId),
      election_schedule_id: selectedSchedule.id,
    });
  };

  const selectedScheduleStateName = selectedSchedule?.state_name;

  return (
    <AdminLayout>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 pb-8">
        <header className="border-b border-slate-200 pb-5 dark:border-slate-800">
          <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">Platform governance</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">Elections & schedules</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
            Register official election dates, then invite an LGA-scoped State Administrator for an active state deployment.
          </p>
        </header>

        {(feedback || deliveryWarning) && (
          <div
            role={deliveryWarning ? 'alert' : 'status'}
            className={`rounded-lg border px-4 py-3 text-sm ${
              deliveryWarning
                ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
                : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-start gap-2">
              {deliveryWarning ? <AlertCircle size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
              <div>
                <p>{feedback}</p>
                {deliveryWarning && <p className="mt-1 text-xs">{deliveryWarning}</p>}
              </div>
            </div>
          </div>
        )}

        {provisionedAdmin && (
          <section className="rounded-xl border border-emerald-400/60 bg-emerald-50 p-4 text-sm text-emerald-950 shadow-sm dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-bold text-emerald-800 dark:text-emerald-300">State Administrator Login Credentials (Email Verification Bypassed)</p>
                <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
                  Share these credentials with {provisionedAdmin.name}. They will be asked to choose a personal password on first sign-in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const text = `ElectWatch State Admin Login\nName: ${provisionedAdmin.name}\nEmail/Username: ${provisionedAdmin.email}\nTemporary Password: ${provisionedAdmin.temporary_password ?? ''}\nUser Code: ${provisionedAdmin.user_code}\nScope: ${provisionedAdmin.state_name} · ${provisionedAdmin.lga_name}\nSchedule: ${provisionedAdmin.election_schedule_title}`;
                  void navigator.clipboard?.writeText(text).then(() => setCopiedCreds(true));
                }}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-white/80 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-white dark:bg-emerald-900/50 dark:text-emerald-100"
              >
                <Copy size={14} aria-hidden="true" />
                {copiedCreds ? 'Copied!' : 'Copy credentials'}
              </button>
            </div>
            <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-lg bg-white/70 p-2.5 dark:bg-slate-950/60">
                <dt className="text-slate-500">Login Email</dt>
                <dd className="mt-0.5 font-mono font-bold break-all">{provisionedAdmin.email}</dd>
              </div>
              <div className="rounded-lg bg-white/70 p-2.5 dark:bg-slate-950/60">
                <dt className="text-slate-500">Temporary Password</dt>
                <dd className="mt-0.5 font-mono font-bold break-all">{provisionedAdmin.temporary_password}</dd>
              </div>
              <div className="rounded-lg bg-white/70 p-2.5 dark:bg-slate-950/60">
                <dt className="text-slate-500">Role &amp; Jurisdiction</dt>
                <dd className="mt-0.5 font-semibold">{provisionedAdmin.state_name} · {provisionedAdmin.lga_name}</dd>
              </div>
              <div className="rounded-lg bg-white/70 p-2.5 dark:bg-slate-950/60">
                <dt className="text-slate-500">Election Schedule</dt>
                <dd className="mt-0.5 font-semibold">{provisionedAdmin.election_schedule_title}</dd>
              </div>
            </dl>
          </section>
        )}

        <section className="grid gap-6 xl:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="mb-5 flex items-start gap-3">
              <span className="rounded-lg bg-blue-50 p-2 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><CalendarDays size={20} aria-hidden="true" /></span>
              <div>
                <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Register election schedule</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Choose an existing election type, then set its title and dates. This creates the election schedule in one step; it does not create a new election type.</p>
              </div>
            </div>
            {catalogQuery.isError || statesQuery.isError ? (
              <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                Could not load election or state options. {getErrorMessage(catalogQuery.error ?? statesQuery.error)}
              </div>
            ) : (
              <form className="grid gap-4 sm:grid-cols-2" onSubmit={onScheduleSubmit}>
                <label className={`${labelClass} sm:col-span-2`}>
                  Election type
                  <select className={fieldClass} value={electionId} onChange={(event) => {
                    setElectionId(event.target.value);
                    setStateId('');
                  }} required>
                    <option value="">Select election type</option>
                    {catalog.map((election) => <option key={election.id} value={election.id}>{election.name}</option>)}
                  </select>
                </label>

                {selectedElection?.scope === 'state' && (
                  <label className={`${labelClass} sm:col-span-2`}>
                    State
                    <select className={fieldClass} value={stateId} onChange={(event) => setStateId(event.target.value)} required>
                      <option value="">Select state</option>
                      {states.map((state) => <option key={state.id} value={state.id}>{state.name}</option>)}
                    </select>
                  </label>
                )}
                {selectedElection?.scope === 'national' && (
                  <p className="sm:col-span-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    National election: schedule applies nationwide and will not be tied to a single state.
                  </p>
                )}

                <label className={`${labelClass} sm:col-span-2`}>
                  Schedule title
                  <input className={fieldClass} value={scheduleTitle} onChange={(event) => setScheduleTitle(event.target.value)} maxLength={255} placeholder="e.g. Kano Governorship Election 2027" required />
                </label>
                <label className={labelClass}>
                  Polling starts
                  <input className={fieldClass} type="datetime-local" value={startsAt} onChange={(event) => { setNowMs(Date.now()); setStartsAt(event.target.value); }} required />
                </label>
                <label className={labelClass}>
                  Polling ends
                  <input className={fieldClass} type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required />
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  Accreditation starts <span className="font-normal text-slate-500">(optional)</span>
                  <input className={fieldClass} type="datetime-local" value={accreditationStartsAt} onChange={(event) => setAccreditationStartsAt(event.target.value)} />
                </label>
                {scheduleError && <p role="alert" className="sm:col-span-2 text-sm text-rose-700 dark:text-rose-300">{scheduleError}</p>}
                {!scheduleReady && (
                  <p className="sm:col-span-2 text-xs text-slate-500 dark:text-slate-400">
                    To register: select an election type{selectedElection?.scope === 'state' ? ' and state' : ''}, enter a title, and provide future polling start and end times. Accreditation, if entered, must be no later than polling start.
                  </p>
                )}
                <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 sm:col-span-2" type="submit" disabled={scheduleMutation.isPending || catalogQuery.isLoading || !scheduleReady}>
                  {scheduleMutation.isPending ? <RefreshCw size={17} className="animate-spin" aria-hidden="true" /> : <CalendarDays size={17} aria-hidden="true" />}
                  {scheduleMutation.isPending ? 'Saving schedule…' : 'Register schedule'}
                </button>
              </form>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="mb-4 flex items-start gap-3">
              <span className="rounded-lg bg-emerald-50 p-2 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><ShieldCheck size={20} aria-hidden="true" /></span>
              <div>
                <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Assign &amp; Provision State Administrator</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Assign an LGA-scoped State Admin to an election schedule and organization deployment.</p>
              </div>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => { setProvisionMode('direct'); setInviteError(''); }}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition ${
                  provisionMode === 'direct'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <KeyRound size={14} aria-hidden="true" /> Bypass email (set password)
              </button>
              <button
                type="button"
                onClick={() => { setProvisionMode('email'); setInviteError(''); }}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition ${
                  provisionMode === 'email'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Mail size={14} aria-hidden="true" /> Send email invite
              </button>
            </div>

            <form className="grid gap-4 sm:grid-cols-2" onSubmit={onInviteSubmit}>
              <label className={`${labelClass} sm:col-span-2`}>
                Election schedule
                <select
                  className={fieldClass}
                  value={selectedScheduleId}
                  onChange={(event) => {
                    const schedule = schedules.find((item) => String(item.id) === event.target.value);
                    setSelectedScheduleId(event.target.value);
                    setInviteStateId(schedule?.state_id ? String(schedule.state_id) : '');
                    setInviteTenantId('');
                    setInviteLgaId('');
                  }}
                  required
                >
                  <option value="">Select a registered schedule</option>
                  {schedules.map((schedule) => (
                    <option key={schedule.id} value={schedule.id}>
                      {schedule.title} {schedule.state_name ? `· ${schedule.state_name}` : '· Nationwide'}
                    </option>
                  ))}
                </select>
              </label>
              {!selectedScheduleStateName && (
                <label className={`${labelClass} sm:col-span-2`}>
                  State to administer
                  <select className={fieldClass} value={inviteStateId} onChange={(event) => {
                    setInviteStateId(event.target.value);
                    setInviteTenantId('');
                    setInviteLgaId('');
                  }} required>
                    <option value="">Select state</option>
                    {states.map((state) => <option key={state.id} value={state.id}>{state.name}</option>)}
                  </select>
                </label>
              )}
              {selectedScheduleStateName && (
                <p className="sm:col-span-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Jurisdiction is fixed to <strong>{selectedScheduleStateName}</strong> by this schedule.
                </p>
              )}
              <label className={`${labelClass} sm:col-span-2`}>
                Organization deployment
                <div className="mt-1.5 flex gap-2">
                <select className={`${fieldClass} mt-0`} value={inviteTenantId} onChange={(event) => {
                  setInviteTenantId(event.target.value);
                  setInviteLgaId('');
                }} required disabled={!invitationStateId || optionsQuery.isLoading}>
                  <option value="">Select deployment</option>
                  {tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.organisation_name} — {tenant.name}{tenant.status === 'pending_payment' ? ' (pending payment)' : ''}</option>)}
                </select>
                <button type="button" onClick={() => { setOrganisationError(''); setOrganisationModalOpen(true); }} disabled={!selectedSchedule || !invitationStateId} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-blue-300 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-800 dark:text-blue-200 dark:hover:bg-blue-950/40" title="Create an organization">
                  <Plus size={16} aria-hidden="true" /> <span className="hidden sm:inline">New</span>
                </button>
                </div>
                {invitationStateId && !optionsQuery.isLoading && tenants.length === 0 && (
                  <span className="mt-1 block text-xs text-amber-700 dark:text-amber-300">No organization deployment is available for this state. Create one to get started.</span>
                )}
              </label>
              {tenants.find((tenant) => String(tenant.id) === inviteTenantId)?.status === 'pending_payment' && (
                <p className="sm:col-span-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">This organization is still pending payment and verification. You can continue setting it up and invite its administrator; this does not mark the organization as verified or paid.</p>
              )}
              <label className={labelClass}>
                Assigned LGA
                <select className={fieldClass} value={inviteLgaId} onChange={(event) => setInviteLgaId(event.target.value)} required disabled={!invitationStateId || optionsQuery.isLoading}>
                  <option value="">Select LGA</option>
                  {lgas.map((lga) => <option key={lga.id} value={lga.id}>{lga.name}</option>)}
                </select>
              </label>
              <label className={labelClass}>
                Administrator full name
                <input className={fieldClass} value={inviteName} onChange={(event) => setInviteName(event.target.value)} maxLength={255} autoComplete="name" required />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Login email / username
                <input className={fieldClass} type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} maxLength={255} autoComplete="email" required />
              </label>
              {provisionMode === 'direct' ? (
                <>
                  <label className={`${labelClass} sm:col-span-2`}>
                    Temporary login password
                    <div className="mt-1.5 flex gap-2">
                      <div className="relative flex-1">
                        <input
                          className={`${fieldClass} mt-0 pr-10 font-mono`}
                          type={showInvitePassword ? 'text' : 'password'}
                          value={invitePassword}
                          onChange={(event) => setInvitePassword(event.target.value)}
                          minLength={8}
                          maxLength={255}
                          placeholder="Minimum 8 characters"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowInvitePassword((v) => !v)}
                          aria-label={showInvitePassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showInvitePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setInvitePassword(generateTemporaryPassword());
                          setShowInvitePassword(true);
                        }}
                        className="min-h-11 shrink-0 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Generate
                      </button>
                    </div>
                  </label>
                  <p className="sm:col-span-2 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    <KeyRound className="mt-0.5 shrink-0" size={15} aria-hidden="true" />
                    Email verification is bypassed for now. The State Admin can sign in immediately using this email and temporary password, and will be prompted to change their password on first login.
                  </p>
                </>
              ) : (
                <p className="sm:col-span-2 flex items-start gap-2 rounded-lg bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
                  <Mail className="mt-0.5 shrink-0" size={15} aria-hidden="true" />
                  The account remains locked as pending until the invitee opens the emailed link, verifies their email, and sets a password. Link validity: 7 days.
                </p>
              )}
              {inviteError && <p role="alert" className="sm:col-span-2 text-sm text-rose-700 dark:text-rose-300">{inviteError}</p>}
              <p className="sm:col-span-2 text-xs text-slate-500 dark:text-slate-400">Pending organization verification/payment does not block setup; the pending status is preserved for later verification.</p>
              <button
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 sm:col-span-2"
                type="submit"
                disabled={
                  inviteMutation.isPending ||
                  provisionMutation.isPending ||
                  !selectedSchedule ||
                  !invitationStateId ||
                  !inviteTenantId ||
                  !inviteLgaId ||
                  !inviteName.trim() ||
                  !inviteEmail.trim() ||
                  (provisionMode === 'direct' && invitePassword.length < 8) ||
                  optionsQuery.isLoading
                }
              >
                {inviteMutation.isPending || provisionMutation.isPending ? (
                  <RefreshCw size={17} className="animate-spin" aria-hidden="true" />
                ) : provisionMode === 'direct' ? (
                  <UserPlus size={17} aria-hidden="true" />
                ) : (
                  <Send size={17} aria-hidden="true" />
                )}
                {provisionMode === 'direct'
                  ? (provisionMutation.isPending ? 'Creating State Admin…' : 'Create State Admin & assign schedule')
                  : (inviteMutation.isPending ? 'Sending invitation…' : 'Create and send invitation')}
              </button>
            </form>
          </div>
        </section>

        {organisationModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !organisationMutation.isPending) setOrganisationModalOpen(false); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="new-organisation-title" className="my-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-6">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3"><span className="rounded-lg bg-blue-50 p-2 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><Building2 size={20} aria-hidden="true" /></span><div><h2 id="new-organisation-title" className="text-lg font-semibold text-slate-950 dark:text-white">Create organization</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Creates a state deployment for {invitationStateId ? states.find((state) => String(state.id) === invitationStateId)?.name : 'the selected state'}.</p></div></div>
                <button type="button" onClick={() => setOrganisationModalOpen(false)} disabled={organisationMutation.isPending} aria-label="Close dialog" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"><X size={18} /></button>
              </div>
              <form className="grid gap-4 sm:grid-cols-2" onSubmit={onOrganisationSubmit}>
                <label className={`${labelClass} sm:col-span-2`}>Organization name<input className={fieldClass} value={organisationName} onChange={(event) => setOrganisationName(event.target.value)} maxLength={255} autoComplete="organization" required /></label>
                <label className={labelClass}>Short code<input className={fieldClass} value={organisationShortCode} onChange={(event) => setOrganisationShortCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))} maxLength={10} placeholder="e.g. APC" required /><span className="mt-1 block text-xs font-normal text-slate-500">Up to 10 letters or numbers.</span></label>
                <label className={labelClass}>Organization type<select className={fieldClass} value={organisationType} onChange={(event) => setOrganisationType(event.target.value as 'political_party' | 'neutral')}><option value="political_party">Political party</option><option value="neutral">Neutral organization</option></select></label>
                {organisationType === 'neutral' && <label className={`${labelClass} sm:col-span-2`}>Organization category<select className={fieldClass} value={neutralCategory} onChange={(event) => setNeutralCategory(event.target.value)} required><option value="">Select category</option><option value="civic_organisation">Civic organization</option><option value="government">Government</option><option value="individual_sponsor">Individual sponsor</option><option value="other">Other</option></select></label>}
                <p className="sm:col-span-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">The organization’s state deployment and licence will remain pending payment and verification. You can still invite its administrator and continue setup; the pending status is retained for later review.</p>
                {organisationError && <p role="alert" className="sm:col-span-2 text-sm text-rose-700 dark:text-rose-300">{organisationError}</p>}
                <div className="sm:col-span-2 flex justify-end gap-2"><button type="button" onClick={() => setOrganisationModalOpen(false)} disabled={organisationMutation.isPending} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button><button type="submit" disabled={organisationMutation.isPending || !selectedSchedule || !invitationStateId} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60">{organisationMutation.isPending ? <RefreshCw size={16} className="animate-spin" /> : <Plus size={16} />}{organisationMutation.isPending ? 'Creating…' : 'Create organization'}</button></div>
              </form>
            </section>
          </div>
        )}

        <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Registered schedules</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Select a schedule above to associate new administrator invitations.</p>
            </div>
            <button type="button" className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 sm:self-auto" onClick={() => void schedulesQuery.refetch()} disabled={schedulesQuery.isFetching}>
              <RefreshCw size={15} className={schedulesQuery.isFetching ? 'animate-spin' : ''} aria-hidden="true" /> Refresh
            </button>
          </div>
          {schedulesQuery.isError ? (
            <p role="alert" className="p-5 text-sm text-rose-700 dark:text-rose-300">Unable to load schedules. {getErrorMessage(schedulesQuery.error)}</p>
          ) : schedulesQuery.isLoading ? (
            <p className="p-5 text-sm text-slate-500">Loading registered schedules…</p>
          ) : schedules.length === 0 ? (
            <p className="p-5 text-sm text-slate-600 dark:text-slate-400">No election schedules registered yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                  <tr><th className="px-5 py-3 font-semibold">Schedule</th><th className="px-5 py-3 font-semibold">Jurisdiction</th><th className="px-5 py-3 font-semibold">Polling window (UTC)</th><th className="px-5 py-3 font-semibold">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {schedules.map((schedule) => (
                    <tr key={schedule.id} className="text-slate-700 dark:text-slate-200">
                      <td className="px-5 py-4"><p className="font-semibold text-slate-950 dark:text-white">{schedule.title}</p><p className="mt-1 text-xs text-slate-500">{schedule.election_name}</p></td>
                      <td className="px-5 py-4">{schedule.state_name || 'Nationwide'}</td>
                      <td className="px-5 py-4"><span>{formatDate(schedule.starts_at, 'UTC')}</span><span className="mx-2 text-slate-400">to</span><span>{formatDate(schedule.ends_at, 'UTC')}</span></td>
                      <td className="px-5 py-4"><span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium capitalize text-blue-800 dark:bg-blue-950/50 dark:text-blue-200"><Clock3 size={13} aria-hidden="true" />{schedule.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-2 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">State Administrator invitations</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {pendingCount} pending {pendingCount === 1 ? 'invitation' : 'invitations'}{selectedSchedule ? ` for ${selectedSchedule.title}` : ' across schedules'}.
              </p>
            </div>
            <button type="button" className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 sm:self-auto" onClick={() => void invitationsQuery.refetch()} disabled={invitationsQuery.isFetching}>
              <RefreshCw size={15} className={invitationsQuery.isFetching ? 'animate-spin' : ''} aria-hidden="true" /> Refresh
            </button>
          </div>
          {invitationsQuery.isError ? (
            <p role="alert" className="p-5 text-sm text-rose-700 dark:text-rose-300">Unable to load invitations. {getErrorMessage(invitationsQuery.error)}</p>
          ) : invitationsQuery.isLoading ? (
            <p className="p-5 text-sm text-slate-500">Loading invitations…</p>
          ) : invitations.length === 0 ? (
            <p className="p-5 text-sm text-slate-600 dark:text-slate-400">No invitations have been created yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {invitations.map((invitation) => (
                <article key={invitation.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-950 dark:text-white">{invitation.name}</p>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        invitation.status === 'accepted'
                          ? invitation.delivery_status === 'bypassed'
                            ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200'
                            : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                          : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                      }`}>
                        {invitation.status === 'accepted'
                          ? invitation.delivery_status === 'bypassed'
                            ? (invitation.must_change_password ? 'Active · Email bypassed (temp password)' : 'Active · Email bypassed')
                            : 'Verified & active'
                          : invitation.is_expired ? 'Expired' : 'Pending verification'}
                      </span>
                    </div>
                    <p className="mt-1 break-all text-sm text-slate-600 dark:text-slate-400">
                      {invitation.email}{invitation.user_code ? ` · ${invitation.user_code}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {invitation.state_name} · {invitation.lga_name} · {invitation.tenant_name}
                      {invitation.election_schedule_title ? ` · ${invitation.election_schedule_title}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Email: {invitation.delivery_status}
                      {invitation.status === 'pending'
                        ? ` · Expires ${formatDate(invitation.expires_at)}`
                        : ` · Active since ${formatDate(invitation.accepted_at)}`}
                    </p>
                    {invitation.delivery_error && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{invitation.delivery_error}</p>}
                  </div>
                  {invitation.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => resendMutation.mutate(invitation.id)}
                      disabled={resendMutation.isPending}
                      className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 sm:self-center"
                    >
                      <Mail size={15} aria-hidden="true" /> Retry email
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
};

export default ElectionsPage;
