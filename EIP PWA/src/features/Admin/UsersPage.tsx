import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import AdminLayout from '../../components/Layout/AdminLayout';
import { Badge, Button } from '../../components/UI';
import { usersAPI, rolesAPI, observerAssignmentsAPI, type AdminUser } from './api';
import api from '../../api';
import { useAuthStore } from '../../store/useAuthStore';
import { geographyAPI, type GeoLga, type GeoPollingUnit } from '../PollingUnits/api';
import { MapPinPlus, Building2, UserX, UserCheck, CheckCircle2, Loader2, Trash2 } from 'lucide-react';
import { isObserverRole, OBSERVER_ROLES } from '../../utils/roles';

const ActionTooltip: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => {
  return (
    <div className="group relative inline-flex items-center justify-center">
      {children}
      <div
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 z-50 flex flex-col items-center opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 ease-out"
      >
        <span className="whitespace-nowrap rounded-lg border border-slate-700/90 bg-slate-900/95 px-2.5 py-1 text-xs font-semibold text-slate-100 shadow-2xl backdrop-blur-md">
          {label}
        </span>
        <span className="h-0 w-0 border-x-4 border-x-transparent border-t-4 border-t-slate-900/95" />
      </div>
    </div>
  );
};


const statusVariant: Record<string, 'success' | 'default' | 'danger'> = {
  active: 'success',
  inactive: 'default',
  suspended: 'danger',
};

/** Render a snake_case role key (e.g. lga_agent) as a human label. */
const formatRoleLabel = (role?: string | null): string => {
  if (!role) return '—';
  return role
    .split('_')
    .map((part) => (part.toLowerCase() === 'lga' ? 'LGA' : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');
};

export const UsersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [assignmentTarget, setAssignmentTarget] = useState<{ user: AdminUser; mode: 'lga' | 'polling-unit' } | null>(null);
  const currentUser = useAuthStore((s) => s.user);
  const currentRole = currentUser?.role ?? currentUser?.role_type;
  const isStateAdmin = currentRole === 'state_admin';
  const isStateScoped = isStateAdmin || currentRole === 'state_master_admin';

  const users = useQuery({
    queryKey: ['admin', 'users', search, roleFilter, statusFilter, page, currentRole, currentUser?.state_id],
    queryFn: () => usersAPI.list({ search: search || undefined, role: roleFilter || undefined, status: statusFilter || undefined, state_id: currentUser?.state_id ?? undefined, page }),
  });

  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: rolesAPI.list });

  const suspendMutation = useMutation({
    mutationFn: (id: number) => usersAPI.suspend(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });

  const list = users.data?.data ?? [];
  const stateAdminRoles = [...OBSERVER_ROLES, 'state_admin', 'state_master_admin'];
  const creatableRoles = (roles.data?.data ?? []).filter((r) => {
    if (currentRole === 'state_admin') return OBSERVER_ROLES.includes(r.name);
    if (currentRole === 'state_master_admin') return stateAdminRoles.includes(r.name);
    return true;
  });
  const visibleRoles = isStateAdmin ? (roles.data?.data ?? []).filter((r) => OBSERVER_ROLES.includes(r.name)) : roles.data?.data ?? [];
  const stateName = currentUser?.state_name ?? 'your state';
  const totalUsers = users.data?.meta?.total ?? users.data?.total ?? list.length;
  const currentPage = users.data?.meta?.current_page ?? users.data?.current_page ?? page;
  const lastPage = users.data?.meta?.last_page ?? users.data?.last_page ?? 1;
  const usersError = users.error as any;
  const usersErrorMessage = usersError?.response?.data?.message ?? usersError?.message ?? 'Check the API connection and your users.view permission.';

  return (
    <AdminLayout>
      <div className="animate-[eipFadeUp_0.6s_ease-out_both] max-w-7xl mx-auto" style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between" style={{ gap: '24px' }}>
          <div>
            <h2 className="font-black text-white tracking-tight" style={{ fontSize: '32px' }}>Observers &amp; Users</h2>
            <p className="font-medium text-slate-400" style={{ fontSize: '15px', marginTop: '6px' }}>
              {isStateScoped ? `Manage observers and assignments in ${stateName}.` : 'Manage field observers, supervisors, and their roles.'}
            </p>
          </div>
          <Button onClick={() => setShowCreate(true)} className="w-full sm:w-auto" style={{ padding: '12px 24px', fontSize: '15px', fontWeight: 'bold' }}>+ {isStateAdmin ? 'Add Field Agent' : 'New User'}</Button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_180px_180px_200px]">
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by name or email…"
            className="flex-1 rounded-xl border border-slate-700/50 bg-slate-800/60 text-white placeholder-slate-400 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all"
            style={{ padding: '14px 20px', fontSize: '15px' }}
          />
          <select
            value={roleFilter}
            onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-700/50 bg-slate-800/60 text-white focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all cursor-pointer"
            style={{ padding: '14px 20px', fontSize: '15px', minWidth: '200px' }}
          >
            <option value="">{isStateAdmin ? 'All field agents' : 'All roles'}</option>
            {visibleRoles.map((r) => (
              <option key={r.id} value={r.name}>{formatRoleLabel(r.name)}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            aria-label="Filter by status"
            className="rounded-xl border border-slate-700/50 bg-slate-800/60 text-white focus:outline-none focus:border-blue-500/50"
            style={{ padding: '14px 20px' }}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>
          <div className="flex items-center rounded-xl border border-slate-700/50 bg-slate-800/60 px-5 text-sm font-semibold text-slate-300">
            State: <span className="ml-1 text-white">{isStateScoped ? stateName : 'All states'}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-700/50 bg-slate-800/40 p-4"><div className="text-xs font-bold uppercase tracking-wider text-slate-500">Users in view</div><div className="mt-1 text-2xl font-black text-white">{users.isLoading ? '—' : totalUsers}</div></div>
          <div className="rounded-2xl border border-slate-700/50 bg-slate-800/40 p-4"><div className="text-xs font-bold uppercase tracking-wider text-slate-500">Active on page</div><div className="mt-1 text-2xl font-black text-emerald-400">{users.isLoading ? '—' : list.filter((u) => u.status === 'active').length}</div></div>
          <div className="rounded-2xl border border-slate-700/50 bg-slate-800/40 p-4"><div className="text-xs font-bold uppercase tracking-wider text-slate-500">Scope</div><div className="mt-1 text-lg font-black text-blue-300">{isStateScoped ? stateName : 'All states'}</div></div>
        </div>

        <div className="overflow-x-auto rounded-3xl border border-slate-700/50 bg-slate-800/40 backdrop-blur-md shadow-2xl">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-900/60 text-slate-400 uppercase tracking-widest font-bold" style={{ fontSize: '12px' }}>
              <tr>
                <th style={{ padding: '24px' }}>Name</th>
                <th style={{ padding: '24px' }}>Email</th>
                <th style={{ padding: '24px' }}>State</th>
                <th style={{ padding: '24px' }}>LGA</th>
                <th style={{ padding: '24px' }}>Role</th>
                <th style={{ padding: '24px' }}>Incidents</th>
                <th style={{ padding: '24px' }}>Status</th>
                <th style={{ padding: '24px' }}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/30">
              {users.isLoading && (
                <tr><td colSpan={8} className="text-center text-slate-500 font-medium" style={{ padding: '40px' }}>Loading…</td></tr>
              )}
              {users.isError && <tr><td colSpan={8} className="text-center text-red-300 font-medium" style={{ padding: '40px' }}>Could not load users: {usersErrorMessage}</td></tr>}
              {!users.isLoading && !users.isError && list.length === 0 && (
                <tr><td colSpan={8} className="text-center text-slate-500 font-medium" style={{ padding: '40px' }}>No users found in {isStateScoped ? stateName : 'this view'}.</td></tr>
              )}
              {list.map((u: AdminUser) => (
                <tr key={u.id} className="hover:bg-slate-800/60 transition-colors duration-150">
                  <td className="text-white font-bold" style={{ padding: '20px 24px', fontSize: '15px' }}>{u.name}</td>
                  <td className="text-slate-300 font-medium" style={{ padding: '20px 24px', fontSize: '14px' }}>{u.email}</td>
                  <td className="text-slate-300 font-medium capitalize" style={{ padding: '20px 24px', fontSize: '14px' }}>{u.state_name ?? '—'}</td>
                  <td className="text-slate-300 font-medium capitalize" style={{ padding: '20px 24px', fontSize: '14px' }}>{u.lga_name ?? '—'}</td>
                  <td className="text-slate-300 font-medium" style={{ padding: '20px 24px', fontSize: '14px' }}>{formatRoleLabel(u.role)}</td>
                  <td className="text-slate-300 font-bold" style={{ padding: '20px 24px', fontSize: '15px' }}>{u.incidents_count ?? 0}</td>
                  <td style={{ padding: '20px 24px' }}>
                    <Badge variant={statusVariant[u.status] ?? 'default'}>{u.status}</Badge>
                  </td>
                  <td style={{ padding: '20px 24px' }}>
                    <div className="flex items-center gap-2">
                      {currentRole === 'state_master_admin' && u.role === 'state_admin' && (
                        <ActionTooltip label="Assign LGA">
                          <button
                            type="button"
                            title="Assign LGA"
                            aria-label={`Assign LGA to ${u.name}`}
                            onClick={() => setAssignmentTarget({ user: u, mode: 'lga' })}
                            className="h-9 w-9 rounded-full flex items-center justify-center border border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-indigo-600 hover:border-indigo-500 hover:text-white transition-all duration-200 hover:scale-110 active:scale-95 shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                          >
                            <Building2 size={16} strokeWidth={2.2} />
                          </button>
                        </ActionTooltip>
                      )}
                      {(currentRole === 'state_master_admin' || currentRole === 'state_admin') && isObserverRole(u.role) && (
                        (u.assignments_count ?? 0) === 0 ? (
                          <ActionTooltip label="Assign polling unit">
                            <button
                              type="button"
                              title="Assign polling unit"
                              aria-label={`Assign polling unit to ${u.name}`}
                              onClick={() => setAssignmentTarget({ user: u, mode: 'polling-unit' })}
                              className="h-9 w-9 rounded-full flex items-center justify-center border border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-blue-600 hover:border-blue-500 hover:text-white transition-all duration-200 hover:scale-110 active:scale-95 shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                            >
                              <MapPinPlus size={16} strokeWidth={2.2} />
                            </button>
                          </ActionTooltip>
                        ) : (
                          <ActionTooltip label="Polling unit assigned (click to reassign)">
                            <button
                              type="button"
                              title="Polling unit assigned (click to reassign)"
                              aria-label={`Polling unit assigned to ${u.name}`}
                              onClick={() => setAssignmentTarget({ user: u, mode: 'polling-unit' })}
                              className="h-9 w-9 rounded-full flex items-center justify-center border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-600 hover:border-emerald-500 hover:text-white transition-all duration-200 hover:scale-110 active:scale-95 shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                            >
                              <CheckCircle2 size={16} strokeWidth={2.2} />
                            </button>
                          </ActionTooltip>
                        )
                      )}
                      {currentRole === 'state_master_admin' && (
                        u.status === 'suspended' ? (
                          <ActionTooltip label="Reactivate user">
                            <button
                              type="button"
                              title="Reactivate user"
                              aria-label={`Reactivate ${u.name}`}
                              disabled={suspendMutation.isPending && suspendMutation.variables === u.id}
                              onClick={() => suspendMutation.mutate(u.id)}
                              className="h-9 w-9 rounded-full flex items-center justify-center border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-600 hover:border-emerald-500 hover:text-white transition-all duration-200 hover:scale-110 active:scale-95 shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {suspendMutation.isPending && suspendMutation.variables === u.id ? (
                                <Loader2 size={16} className="animate-spin text-emerald-400" />
                              ) : (
                                <UserCheck size={16} strokeWidth={2.2} />
                              )}
                            </button>
                          </ActionTooltip>
                        ) : (
                          <ActionTooltip label="Suspend user">
                            <button
                              type="button"
                              title="Suspend user"
                              aria-label={`Suspend ${u.name}`}
                              disabled={suspendMutation.isPending && suspendMutation.variables === u.id}
                              onClick={() => suspendMutation.mutate(u.id)}
                              className="h-9 w-9 rounded-full flex items-center justify-center border border-rose-500/40 bg-rose-500/15 text-rose-400 hover:bg-rose-600 hover:border-rose-600 hover:text-white transition-all duration-200 hover:scale-110 active:scale-95 shadow-md focus:outline-none focus:ring-2 focus:ring-rose-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {suspendMutation.isPending && suspendMutation.variables === u.id ? (
                                <Loader2 size={16} className="animate-spin text-rose-400" />
                              ) : (
                                <UserX size={16} strokeWidth={2.2} />
                              )}
                            </button>
                          </ActionTooltip>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {lastPage > 1 && <div className="flex items-center justify-between text-sm text-slate-400">
          <span>Page {currentPage} of {lastPage} · {totalUsers} users</span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={currentPage <= 1 || users.isFetching} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</Button>
            <Button variant="secondary" size="sm" disabled={currentPage >= lastPage || users.isFetching} onClick={() => setPage((value) => Math.min(lastPage, value + 1))}>Next</Button>
          </div>
        </div>}
      </div>

      {showCreate && (
        <CreateUserModal
          roles={creatableRoles}
          lockedStateId={isStateScoped ? currentUser?.state_id ?? undefined : undefined}
          lockedStateName={currentUser?.state_name ?? undefined}
          lockRole={isStateAdmin}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
          }}
        />
      )}
      {assignmentTarget && (
        <AssignmentModal
          user={assignmentTarget.user}
          mode={assignmentTarget.mode}
          onClose={() => setAssignmentTarget(null)}
          onSuccess={() => {
            setAssignmentTarget(null);
            queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
            queryClient.invalidateQueries({ queryKey: ['assignments'] });
          }}
        />
      )}
    </AdminLayout>
  );
};

const modalError = (error: any): string => {
  const errors = error?.response?.data?.errors;
  const first = errors ? Object.values(errors)[0] as string[] | undefined : undefined;
  return first?.[0] ?? error?.response?.data?.message ?? 'The assignment could not be saved.';
};

const pollingUnitLabel = (unit: GeoPollingUnit) =>
  `${unit.name}${unit.pu_code ? ` (${unit.pu_code})` : ''}`;

const SearchablePollingUnitSelect: React.FC<{
  inputId: string;
  options: GeoPollingUnit[];
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}> = ({ inputId, options, value, onChange, disabled }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = `${inputId}-options`;
  const selected = options.find((unit) => String(unit.id) === value);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const matches = options.filter((unit) =>
    pollingUnitLabel(unit).toLocaleLowerCase().includes(normalizedQuery),
  );
  const visibleOptions = matches.slice(0, 50);

  const selectOption = (unit: GeoPollingUnit) => {
    onChange(String(unit.id));
    setQuery('');
    setOpen(false);
  };

  return (
    <div className="relative mt-2">
      <input
        id={inputId}
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && visibleOptions[activeIndex] ? `${listId}-${visibleOptions[activeIndex].id}` : undefined}
        autoComplete="off"
        required
        value={open ? query : selected ? pollingUnitLabel(selected) : ''}
        placeholder={disabled ? 'Select an LGA first' : 'Search by polling unit name or code…'}
        disabled={disabled}
        onFocus={() => {
          setQuery(selected ? pollingUnitLabel(selected) : '');
          setActiveIndex(0);
          setOpen(true);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setOpen(true);
          onChange('');
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!open) {
              setQuery('');
              setOpen(true);
              setActiveIndex(0);
            } else {
              setActiveIndex((index) => Math.max(0, Math.min(index + 1, visibleOptions.length - 1)));
            }
          } else if (event.key === 'ArrowUp' && open) {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
          } else if (event.key === 'Enter' && open && visibleOptions[activeIndex]) {
            event.preventDefault();
            selectOption(visibleOptions[activeIndex]);
          } else if (event.key === 'Escape' && open) {
            event.preventDefault();
            setOpen(false);
            setQuery('');
            inputRef.current?.blur();
          }
        }}
        className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3 text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-[60] mt-2 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1 shadow-2xl"
        >
          {visibleOptions.map((unit, index) => (
            <li
              id={`${listId}-${unit.id}`}
              key={unit.id}
              role="option"
              aria-selected={String(unit.id) === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectOption(unit)}
              className={`cursor-pointer rounded-lg px-3 py-2 text-sm text-white hover:bg-slate-800 ${index === activeIndex ? 'bg-slate-800' : ''}`}
            >
              <span className="block">{unit.name}</span>
              {unit.pu_code && <span className="mt-0.5 block text-xs text-slate-400">{unit.pu_code}</span>}
            </li>
          ))}
          {visibleOptions.length === 0 && (
            <li className="px-3 py-3 text-sm text-slate-400">No polling units match that search.</li>
          )}
          {matches.length > visibleOptions.length && (
            <li className="px-3 py-2 text-xs text-slate-500">Showing the first 50 matches. Type more to narrow the list.</li>
          )}
        </ul>
      )}
    </div>
  );
};

const AssignmentModal: React.FC<{
  user: AdminUser;
  mode: 'lga' | 'polling-unit';
  onClose: () => void;
  onSuccess: () => void;
}> = ({ user, mode, onClose, onSuccess }) => {
  const [selectedLgaId, setSelectedLgaId] = useState('');
  const [selectedPuId, setSelectedPuId] = useState('');
  const [scheduleId, setScheduleId] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedLgaId('');
    setSelectedPuId('');
  }, [user.id, mode]);

  const lgasQuery = useQuery({
    queryKey: ['assignment-options', 'lgas', user.state_id, user.id, mode],
    queryFn: () => geographyAPI.lgas(),
  });
  const lgas = (lgasQuery.data ?? []).filter((lga: GeoLga) => lga.state_id === user.state_id);

  const assignedLgasQuery = useQuery({
    queryKey: ['admin', 'users', user.id, 'lga-assignments'],
    queryFn: () => usersAPI.lgaAssignments(user.id),
    enabled: mode === 'lga',
  });
  const pollingUnitsQuery = useQuery({
    queryKey: ['assignment-options', 'polling-units', user.state_id, selectedLgaId, user.id],
    queryFn: () => geographyAPI.pollingUnits({ lga_id: Number(selectedLgaId), all: true }),
    enabled: mode === 'polling-unit' && Boolean(selectedLgaId),
  });
  const pollingUnits = (pollingUnitsQuery.data?.data ?? []).filter((pu: GeoPollingUnit) => pu.lga_id === Number(selectedLgaId));
  const schedulesQuery = useQuery({
    queryKey: ['election-schedules', user.state_id],
    queryFn: async () =>
      (await api.get<{ data: { id: number; state_id?: number | null; title?: string; election_name?: string; starts_at: string }[] }>('/elections/upcoming', {
        params: { assignable: 1 },
      })).data ?? [],
  });
  const schedules = schedulesQuery.data ?? [];

  const lgaMutation = useMutation({
    mutationFn: (lgaId: number) => usersAPI.assignLga(user.id, lgaId),
    onSuccess: () => {
      setError(null);
      void assignedLgasQuery.refetch();
    },
    onError: (err) => setError(modalError(err)),
  });
  const removeLgaMutation = useMutation({
    mutationFn: (lgaId: number) => usersAPI.removeLga(user.id, lgaId),
    onSuccess: () => {
      setError(null);
      void assignedLgasQuery.refetch();
    },
    onError: (err) => setError(modalError(err)),
  });
  const pollingUnitMutation = useMutation({
    mutationFn: () => observerAssignmentsAPI.create({
      user_id: user.id,
      polling_unit_id: Number(selectedPuId),
      election_schedule_id: Number(scheduleId),
    }),
    onSuccess,
    onError: (err) => setError(modalError(err)),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" role="presentation">
      <div className="w-full max-w-lg rounded-3xl border border-slate-700/50 bg-slate-900 shadow-2xl p-6 sm:p-8" role="dialog" aria-modal="true">
        <h3 className="text-2xl font-black text-white">{mode === 'lga' ? 'Assign political LGA' : 'Assign polling unit'}</h3>
        <p className="mt-2 mb-6 text-sm text-slate-400">For {user.name} · {user.state_name ?? 'Assigned state'}</p>
        {error && <div className="mb-4 rounded-xl border border-red-700/40 bg-red-950/50 p-3 text-sm text-red-300">{error}</div>}

        {mode === 'lga' ? (
          <div className="space-y-5">
            <label className="block text-sm font-semibold text-slate-300">
              Political LGA
              <select value={selectedLgaId} onChange={(e) => setSelectedLgaId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-800 p-3 text-white" disabled={lgasQuery.isLoading || lgas.length === 0}>
                <option value="">Select an LGA</option>
                {lgas.map((lga) => <option key={lga.id} value={lga.id}>{lga.name}</option>)}
              </select>
            </label>
            {lgasQuery.isLoading && <p className="text-sm text-slate-400">Loading LGAs for {user.state_name ?? 'this state'}…</p>}
            {!lgasQuery.isLoading && !lgasQuery.isError && lgas.length === 0 && <p className="rounded-xl bg-amber-950/30 p-3 text-sm text-amber-200">No LGAs are available in {user.state_name ?? 'this state'} for your account.</p>}
            <Button
              disabled={!selectedLgaId || lgaMutation.isPending}
              isLoading={lgaMutation.isPending}
              onClick={() => { setError(null); lgaMutation.mutate(Number(selectedLgaId)); }}
            >Add LGA access</Button>
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Assigned LGAs</h4>
              {assignedLgasQuery.isLoading ? <p className="text-sm text-slate-400">Loading assignments…</p> : (
                <div className="space-y-2">
                  {(assignedLgasQuery.data?.data ?? []).map((assignment) => (
                    <div key={assignment.id} className="flex items-center justify-between rounded-xl bg-slate-800/70 px-3 py-2">
                      <span className="text-sm text-white">{assignment.lga?.name ?? `LGA ${assignment.lga_id}`}</span>
                      <ActionTooltip label="Remove LGA assignment">
                        <button
                          type="button"
                          title="Remove LGA assignment"
                          aria-label={`Remove ${assignment.lga?.name ?? assignment.lga_id} assignment`}
                          disabled={removeLgaMutation.isPending && removeLgaMutation.variables === assignment.lga_id}
                          onClick={() => removeLgaMutation.mutate(assignment.lga_id)}
                          className="h-8 w-8 rounded-full flex items-center justify-center border border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-600 hover:border-rose-600 hover:text-white transition-all duration-200 hover:scale-110 active:scale-95 shadow-sm focus:outline-none focus:ring-2 focus:ring-rose-500/50 disabled:opacity-50"
                        >
                          {removeLgaMutation.isPending && removeLgaMutation.variables === assignment.lga_id ? (
                            <Loader2 size={14} className="animate-spin text-rose-400" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                        </button>
                      </ActionTooltip>
                    </div>
                  ))}
                  {!assignedLgasQuery.data?.data.length && <p className="text-sm text-slate-500">No LGAs assigned yet.</p>}
                </div>
              )}
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (!selectedPuId) {
              setError('Choose a polling unit from the search results.');
              return;
            }
            setError(null);
            pollingUnitMutation.mutate();
          }}>
            <label className="block text-sm font-semibold text-slate-300">
              Political LGA
              <select required value={selectedLgaId} onChange={(e) => { setSelectedLgaId(e.target.value); setSelectedPuId(''); }} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-800 p-3 text-white" disabled={lgasQuery.isLoading || lgas.length === 0}>
                <option value="">Select an LGA</option>
                {lgas.map((lga) => <option key={lga.id} value={lga.id}>{lga.name}</option>)}
              </select>
            </label>
            {lgasQuery.isLoading && <p className="text-sm text-slate-400">Loading LGAs for {user.state_name ?? 'this state'}…</p>}
            {!lgasQuery.isLoading && !lgasQuery.isError && lgas.length === 0 && <p className="rounded-xl bg-amber-950/30 p-3 text-sm text-amber-200">No assigned LGAs are available for this account. Ask the state master admin to assign an LGA before assigning observers.</p>}
            <div>
              <label htmlFor={`polling-unit-search-${user.id}`} className="block text-sm font-semibold text-slate-300">
                Polling unit
              </label>
              <SearchablePollingUnitSelect
                inputId={`polling-unit-search-${user.id}`}
                options={pollingUnits}
                value={selectedPuId}
                onChange={setSelectedPuId}
                disabled={!selectedLgaId || pollingUnitsQuery.isLoading || pollingUnits.length === 0}
              />
            </div>
            {selectedLgaId && !pollingUnitsQuery.isLoading && !pollingUnitsQuery.isError && pollingUnits.length === 0 && <p className="text-sm text-amber-200">No polling units were found for the selected LGA.</p>}
            <label className="block text-sm font-semibold text-slate-300">
              Registered election
              <select required value={scheduleId} onChange={(e) => setScheduleId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-800 p-3 text-white disabled:cursor-not-allowed disabled:opacity-60" disabled={schedulesQuery.isLoading || schedules.length === 0}>
                <option value="">{schedulesQuery.isLoading ? 'Loading registered elections…' : 'Select an election'}</option>
                {schedules.map((schedule: { id: number; title?: string; election_name?: string; starts_at: string }) => <option key={schedule.id} value={schedule.id}>{(schedule.title || schedule.election_name)} · {new Date(schedule.starts_at).toLocaleDateString()}</option>)}
              </select>
              {!schedulesQuery.isLoading && !schedulesQuery.isError && schedules.length === 0 && (
                <span className="mt-1.5 block text-xs font-normal text-amber-300">
                  No active election is set for your state by the Super Admin yet. Observer assignment requires an active state election schedule.
                </span>
              )}
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
              <Button type="submit" isLoading={pollingUnitMutation.isPending} disabled={!selectedPuId || !scheduleId}>Assign observer</Button>
            </div>
          </form>
        )}

        {mode === 'lga' && <div className="mt-6 flex justify-end"><Button type="button" variant="secondary" onClick={onClose}>Done</Button></div>}
        {(lgasQuery.isError || pollingUnitsQuery.isError || assignedLgasQuery.isError) && !error && (
          <p className="mt-4 text-sm text-amber-300">Could not load assignment options. Refresh and try again.</p>
        )}
      </div>
    </div>
  );
};

const CreateUserModal: React.FC<{
  roles: { id: number; name: string }[];
  lockedStateId?: number;
  lockedStateName?: string;
  lockRole?: boolean;
  onClose: () => void;
  onCreated: () => void;
}> = ({ roles, lockedStateId, lockedStateName, lockRole = false, onClose, onCreated }) => {
  const [form, setForm] = useState<{ name: string; email: string; password: string; role: string; state_id?: number; lga_id?: number; contestant_registration_id?: number }>({
    name: '',
    email: '',
    password: '',
    role: roles[0]?.name ?? 'observer',
    state_id: lockedStateId,
  });
  const [error, setError] = useState<string | null>(null);

  const states = useQuery({
    queryKey: ['geography', 'states'],
    queryFn: () => api.get<any[]>('/geography/states'),
    enabled: !lockedStateId,
  });

  const stateList = Array.isArray(states.data) ? states.data : (states.data as any)?.data || [];
  const needsLga = isObserverRole(form.role) || form.role === 'state_admin';
  const lgas = useQuery({
    queryKey: ['admin-user-create', 'lgas', form.state_id, form.role],
    queryFn: () => api.get<any[]>('/geography/lgas', { params: { state_id: form.state_id, for_observer_assignment: isObserverRole(form.role) ? 1 : undefined } }),
    enabled: needsLga && Boolean(form.state_id),
  });
  const lgaList = Array.isArray(lgas.data) ? lgas.data : (lgas.data as any)?.data ?? [];
  const elections = useQuery({
    queryKey: ['admin-user-create', 'registered-elections', form.state_id],
    queryFn: async () =>
      (await api.get<{ data: any[] }>('/elections/upcoming', {
        params: { assignable: 1 },
      })).data ?? [],
    enabled: isObserverRole(form.role) && Boolean(form.state_id),
  });
  const eligibleElections = (elections.data ?? []).filter((item: any) => Number(item.contestant_registration_id) > 0);

  useEffect(() => {
    setForm((current) => ({ ...current, state_id: lockedStateId ?? current.state_id }));
  }, [lockedStateId]);

  const createMutation = useMutation({
    mutationFn: () => usersAPI.create(form),
    onSuccess: onCreated,
    onError: (err: any) => setError(err.response?.data?.message || 'Failed to create user.'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-700/50 bg-slate-900 shadow-[0_0_50px_rgba(0,0,0,0.5)]" style={{ padding: '32px' }}>
        <h3 className="font-black text-white tracking-tight" style={{ fontSize: '24px', marginBottom: '8px' }}>{lockRole ? 'Add field agent' : 'New User'}</h3>
        <p className="text-sm text-slate-400" style={{ marginBottom: '24px' }}>Choose the state and LGA that define this user’s work area.</p>
        {error && <div className="text-red-400 bg-red-950/50 border border-red-700/40 rounded-xl font-medium" style={{ padding: '12px 16px', marginBottom: '20px', fontSize: '14px' }}>{error}</div>}
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
          onSubmit={(e) => { e.preventDefault(); setError(null); createMutation.mutate(); }}
        >
          <input required placeholder="Full name" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all" style={{ padding: '14px 16px', fontSize: '15px' }} />
          <input required type="email" placeholder="Email" value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all" style={{ padding: '14px 16px', fontSize: '15px' }} />
          <input required type="password" placeholder="Temporary password" value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all" style={{ padding: '14px 16px', fontSize: '15px' }} />
          {lockedStateId ? (
            <div className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-slate-200">State: <strong>{lockedStateName ?? stateList.find((s: any) => s.id === lockedStateId)?.name ?? 'Assigned state'}</strong></div>
          ) : <select
            value={form.state_id ?? ''}
            required={needsLga}
            onChange={(e) => setForm({ ...form, state_id: e.target.value ? Number(e.target.value) : undefined, lga_id: undefined })}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all capitalize" style={{ padding: '14px 16px', fontSize: '15px' }}
          >
            <option value="">Select State (Optional)</option>
            {stateList.map((s: any) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>}

          {needsLga && (
            <label className="block text-sm font-semibold text-slate-300">
              {form.role === 'observer' ? 'Observer LGA' : form.role === 'party_agent' ? 'Party Agent LGA' : 'Assigned LGA'}
              <select
                required
                value={form.lga_id ?? ''}
                disabled={!form.state_id || lgas.isLoading || lgaList.length === 0}
                onChange={(e) => setForm({ ...form, lga_id: e.target.value ? Number(e.target.value) : undefined })}
                className="mt-2 w-full bg-slate-800 border border-slate-700 rounded-xl text-white disabled:cursor-not-allowed disabled:opacity-60"
                style={{ padding: '14px 16px', fontSize: '15px' }}
              >
                <option value="">{!form.state_id ? 'Select a state first' : lgas.isLoading ? 'Loading LGAs…' : 'Select an LGA'}</option>
                {lgaList.map((lga: GeoLga) => <option key={lga.id} value={lga.id}>{lga.name}</option>)}
              </select>
              {lgas.isError && <span className="mt-1 block text-xs text-red-300">Could not load LGAs for this state.</span>}
              {!lgas.isLoading && !lgas.isError && form.state_id && lgaList.length === 0 && <span className="mt-1 block text-xs text-amber-300">No LGAs are available in this state.</span>}
            </label>
          )}

          {isObserverRole(form.role) && eligibleElections.length > 0 && (
            <label className="block text-sm font-semibold text-slate-300">
              Linked contestant election (optional)
              <select value={form.contestant_registration_id ?? ''}
                disabled={elections.isLoading}
                onChange={(e) => setForm({ ...form, contestant_registration_id: e.target.value ? Number(e.target.value) : undefined })}
                className="mt-2 w-full bg-slate-800 border border-slate-700 rounded-xl text-white disabled:cursor-not-allowed disabled:opacity-60"
                style={{ padding: '14px 16px', fontSize: '15px' }}>
                <option value="">None (assign election separately)</option>
                {eligibleElections.map((item: any) => <option key={item.contestant_registration_id} value={item.contestant_registration_id}>{(item.title || item.election_name)} · {new Date(item.starts_at).toLocaleDateString()}</option>)}
              </select>
            </label>
          )}

          <label className="block text-sm font-semibold text-slate-300">
            Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value, lga_id: undefined, contestant_registration_id: undefined })}
              className="mt-2 w-full bg-slate-800 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all" style={{ padding: '14px 16px', fontSize: '15px' }}>
              {roles.map((r) => <option key={r.id} value={r.name}>{formatRoleLabel(r.name)}</option>)}
            </select>
          </label>

          <div className="flex justify-end" style={{ gap: '12px', marginTop: '16px' }}>
            <Button type="button" variant="secondary" onClick={onClose} style={{ padding: '12px 24px', fontWeight: 'bold' }}>Cancel</Button>
            <Button type="submit" isLoading={createMutation.isPending} style={{ padding: '12px 24px', fontWeight: 'bold' }}>Create User</Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UsersPage;
