import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  CircleAlert,
  Ellipsis,
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldPlus,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import AdminLayout from '../../../components/Layout/AdminLayout';
import { usersAPI, rolesAPI, permissionsAPI, type AdminUser, type Role, type Permission } from '../api';
import { geographyAPI, type GeoLga } from '../../PollingUnits/api';
import { isObserverRole } from '../../../utils/roles';

/* ────────────────────────────────────────────────────────────────────────────
   Shared helpers
   ──────────────────────────────────────────────────────────────────────────── */

const SYSTEM_ROLES = new Set([
  'cybernet_superadmin',
  'national_master_admin',
  'state_master_admin',
  'state_admin',
  'observer',
  'party_agent',
  'lga_agent',
  'ward_agent',
]);

const labelize = (value: string): string =>
  value
    .split(/[-_]/)
    .map((part) => (part.toLowerCase() === 'lga' ? 'LGA' : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');

const initialsOf = (name: string): string =>
  name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

const errorMessage = (error: unknown, fallback: string): string => {
  const err = error as {
    response?: { data?: { message?: string; errors?: Record<string, string[]> } };
    message?: string;
  };
  const firstFieldError = err?.response?.data?.errors
    ? Object.values(err.response.data.errors)[0]?.[0]
    : undefined;
  return firstFieldError ?? err?.response?.data?.message ?? err?.message ?? fallback;
};

const roleBadgeClass = (role?: string | null): string => {
  switch (role) {
    case 'cybernet_superadmin':
      return 'border-purple-500/40 bg-purple-500/15 text-purple-200';
    case 'national_master_admin':
      return 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200';
    case 'state_master_admin':
      return 'border-blue-500/40 bg-blue-500/15 text-blue-200';
    case 'state_admin':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-200';
    case 'observer':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
    case 'party_agent':
      return 'border-teal-500/40 bg-teal-500/15 text-teal-200';
    case 'lga_agent':
      return 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200';
    case 'ward_agent':
      return 'border-lime-500/40 bg-lime-500/15 text-lime-200';
    default:
      return 'border-slate-600/60 bg-slate-700/40 text-slate-300';
  }
};

const statusBadgeClass = (status: string): string => {
  if (status === 'active') return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
  if (status === 'suspended') return 'border-rose-500/40 bg-rose-500/15 text-rose-200';
  return 'border-slate-600/60 bg-slate-700/40 text-slate-300';
};

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const Icon = status === 'active' ? UserCheck : status === 'suspended' ? UserX : Circle;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold capitalize ${statusBadgeClass(status)}`}
    >
      <Icon size={12} aria-hidden="true" />
      {status}
    </span>
  );
};

const RoleBadge: React.FC<{ role?: string | null }> = ({ role }) =>
  role ? (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${roleBadgeClass(role)}`}
    >
      {labelize(role)}
    </span>
  ) : (
    <span className="text-sm text-slate-500">—</span>
  );

const useDebounced = <T,>(value: T, delay = 350): T => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
};

const generatePassword = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  const bytes = new Uint32Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (n) => chars[n % chars.length]).join('');
};

/* ────────────────────────────────────────────────────────────────────────────
   Primitives — Modal, Combobox, KebabMenu
   ──────────────────────────────────────────────────────────────────────────── */

const Modal: React.FC<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  closeOnOverlay?: boolean;
}> = ({ title, subtitle, onClose, children, footer, size = 'md', closeOnOverlay = true }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useRef(`ac-modal-${Math.random().toString(36).slice(2)}`).current;

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusables = (): HTMLElement[] =>
      panel
        ? Array.from(
            panel.querySelectorAll<HTMLElement>(
              'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((el) => el.offsetParent !== null)
        : [];

    const focusTimer = window.setTimeout(() => {
      const list = focusables();
      (list[0] ?? panel)?.focus();
    }, 0);

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const list = focusables();
      if (list.length === 0) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const maxW = size === 'sm' ? 'max-w-md' : size === 'lg' ? 'max-w-3xl' : 'max-w-xl';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (closeOnOverlay && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-[90vh] w-full ${maxW} flex-col overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-900 shadow-2xl focus:outline-none`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <h3 id={titleId} className="text-lg font-bold text-white">
              {title}
            </h3>
            {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex items-center justify-end gap-3 border-t border-slate-800 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
};

interface ComboOption {
  value: string;
  label: string;
  hint?: string;
}

const Combobox: React.FC<{
  id: string;
  options: ComboOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  clearLabel?: string;
  ariaLabel?: string;
}> = ({ id, options, value, onChange, placeholder, disabled, clearLabel, ariaLabel }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = `${id}-listbox`;
  const selected = options.find((option) => option.value === value) ?? null;

  useEffect(() => {
    if (!open) return;
    const onDocDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [open]);

  const normalized = query.trim().toLowerCase();
  const matched = options.filter((option) =>
    `${option.label} ${option.hint ?? ''}`.toLowerCase().includes(normalized),
  );
  const visible = matched.slice(0, 100);
  const items: ComboOption[] = clearLabel ? [{ value: '', label: clearLabel }, ...visible] : visible;

  const choose = (option: ComboOption) => {
    onChange(option.value);
    setQuery('');
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
        size={15}
        aria-hidden="true"
      />
      <input
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        autoComplete="off"
        disabled={disabled}
        value={open ? query : selected?.label ?? ''}
        placeholder={placeholder}
        onFocus={() => {
          setOpen(true);
          setQuery('');
          setActiveIndex(0);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!open) {
              setOpen(true);
              setActiveIndex(0);
            } else {
              setActiveIndex((index) => Math.min(index + 1, items.length - 1));
            }
          } else if (event.key === 'ArrowUp' && open) {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
          } else if (event.key === 'Enter' && open && items[activeIndex]) {
            event.preventDefault();
            choose(items[activeIndex]);
          } else if (event.key === 'Escape' && open) {
            event.preventDefault();
            setOpen(false);
            setQuery('');
          }
        }}
        className="w-full rounded-xl border border-slate-700 bg-slate-800/80 py-2.5 pl-9 pr-9 text-sm text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
      />
      {value && !disabled && (
        <button
          type="button"
          aria-label="Clear selection"
          onClick={() => {
            onChange('');
            setQuery('');
          }}
          className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-700 hover:text-white"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-2 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1 shadow-2xl"
        >
          {items.map((option) => (
            <li
              key={option.value === '' ? '__clear__' : option.value}
              role="option"
              aria-selected={option.value === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option)}
              className={`cursor-pointer rounded-lg px-3 py-2 text-sm ${
                option.value === value ? 'bg-indigo-600/25 text-white' : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className="block">{option.label}</span>
              {option.hint && <span className="mt-0.5 block text-xs text-slate-400">{option.hint}</span>}
            </li>
          ))}
          {visible.length === 0 && (
            <li className="px-3 py-3 text-sm text-slate-400">No matches for that search.</li>
          )}
          {matched.length > visible.length && (
            <li className="px-3 py-2 text-xs text-slate-500">Showing the first 100 matches. Type to narrow.</li>
          )}
        </ul>
      )}
    </div>
  );
};

interface MenuItemDef {
  id: string;
  label: string;
  icon: React.ReactNode;
  onSelect: () => void;
  tone?: 'default' | 'danger';
}

const KebabMenu: React.FC<{ items: MenuItemDef[]; busy?: boolean; ariaLabel?: string }> = ({
  items,
  busy,
  ariaLabel = 'More actions',
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={busy}
        onClick={() => setOpen((value) => !value)}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-800/80 text-slate-300 transition-all hover:border-indigo-500 hover:bg-indigo-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
      >
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ellipsis size={16} aria-hidden="true" />}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 w-52 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 py-1 shadow-2xl"
        >
          {items.map((item) => (
            <React.Fragment key={item.id}>
              {item.tone === 'danger' && <div className="my-1 h-px bg-slate-800" />}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm transition-colors ${
                  item.tone === 'danger'
                    ? 'text-rose-300 hover:bg-rose-600/20'
                    : 'text-slate-200 hover:bg-slate-800'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};

const primaryButton =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButton =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50';
const dangerButton =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50';
const fieldLabel = 'block text-sm font-semibold text-slate-300';
const fieldInput =
  'mt-2 w-full rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60';

const ErrorBanner: React.FC<{ message: string }> = ({ message }) => (
  <div
    role="alert"
    className="flex items-start gap-2 rounded-xl border border-rose-700/50 bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-200"
  >
    <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
    <span>{message}</span>
  </div>
);

/* ────────────────────────────────────────────────────────────────────────────
   Users tab
   ──────────────────────────────────────────────────────────────────────────── */

type SortKey = 'name' | 'state' | 'role' | 'status';

const SortHeader: React.FC<{
  label: string;
  sortKey: SortKey;
  active: SortKey | null;
  dir: 'asc' | 'desc';
  onSort: (key: SortKey) => void;
  className?: string;
}> = ({ label, sortKey, active, dir, onSort, className = '' }) => {
  const isActive = active === sortKey;
  return (
    <th scope="col" aria-sort={isActive ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={className}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="inline-flex items-center gap-1.5 font-bold uppercase tracking-widest text-slate-400 transition-colors hover:text-slate-200"
      >
        {label}
        {isActive ? (
          dir === 'asc' ? (
            <ChevronUp size={13} aria-hidden="true" />
          ) : (
            <ChevronDown size={13} aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown size={12} className="text-slate-600" aria-hidden="true" />
        )}
      </button>
    </th>
  );
};

const EditUserModal: React.FC<{
  user: AdminUser;
  roleOptions: Role[];
  onClose: () => void;
  onSaved: (message: string) => void;
}> = ({ user, roleOptions, onClose, onSaved }) => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: user.name,
    email: user.email,
    phone: user.phone ?? '',
    state_id: user.state_id ? String(user.state_id) : '',
    lga_id: user.lga_id ? String(user.lga_id) : '',
    role: user.role ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const states = useQuery({ queryKey: ['geography', 'states'], queryFn: geographyAPI.states, staleTime: Infinity });
  const lgas = useQuery({ queryKey: ['geography', 'lgas'], queryFn: () => geographyAPI.lgas(), staleTime: Infinity });

  const stateList = states.data ?? [];
  const stateOptions = useMemo(
    () => stateList.map((s) => ({ value: String(s.id), label: s.name })),
    [stateList],
  );
  const lgaOptions = useMemo(
    () =>
      (lgas.data ?? [])
        .filter((lga: GeoLga) => String(lga.state_id) === form.state_id)
        .map((lga) => ({ value: String(lga.id), label: lga.name })),
    [lgas.data, form.state_id],
  );

  const isLastSuperAdmin = false; // server enforces the hard rule; we surface its message verbatim.

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const profile: Record<string, unknown> = {};
      if (form.name !== user.name) profile.name = form.name;
      if (form.email !== user.email) profile.email = form.email;
      if ((form.phone || null) !== (user.phone || null)) profile.phone = form.phone || null;
      if (form.state_id !== (user.state_id ? String(user.state_id) : '')) {
        profile.state_id = form.state_id ? Number(form.state_id) : null;
      }
      if (form.lga_id !== (user.lga_id ? String(user.lga_id) : '')) {
        profile.lga_id = form.lga_id ? Number(form.lga_id) : null;
      }

      if (Object.keys(profile).length > 0) {
        await usersAPI.update(user.id, profile);
      }
      if (form.role && form.role !== user.role) {
        await usersAPI.assignRole(user.id, form.role);
      }

      await queryClient.invalidateQueries({ queryKey: ['admin', 'access-control-users'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
      onSaved('User updated.');
    } catch (err) {
      setError(errorMessage(err, 'The user could not be updated.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Edit user"
      subtitle={`${user.name} · ${user.email}`}
      onClose={onClose}
      closeOnOverlay={!saving}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            type="button"
            className={primaryButton}
            onClick={() => void save()}
            disabled={saving}
          >
            {saving && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            Save changes
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className={fieldLabel}>
            Full name
            <input
              className={fieldInput}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label className={fieldLabel}>
            Email
            <input
              type="email"
              className={fieldInput}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label className={fieldLabel}>
            Phone
            <input
              className={fieldInput}
              value={form.phone}
              placeholder="Optional"
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </label>
          <div>
            <label className={fieldLabel} htmlFor={`edit-role-${user.id}`}>
              Role
            </label>
            <select
              id={`edit-role-${user.id}`}
              className={fieldInput}
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              {roleOptions.map((role) => (
                <option key={role.id} value={role.name}>
                  {labelize(role.name)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={fieldLabel} htmlFor={`edit-state-${user.id}`}>
              State
            </label>
            <div className="mt-2">
              <Combobox
                id={`edit-state-${user.id}`}
                ariaLabel="State"
                value={form.state_id}
                onChange={(value) => setForm({ ...form, state_id: value, lga_id: '' })}
                options={stateOptions}
                clearLabel="No state"
                placeholder="Search states…"
              />
            </div>
          </div>
          <div>
            <label className={fieldLabel} htmlFor={`edit-lga-${user.id}`}>
              LGA
            </label>
            <div className="mt-2">
              <Combobox
                id={`edit-lga-${user.id}`}
                ariaLabel="LGA"
                value={form.lga_id}
                onChange={(value) => setForm({ ...form, lga_id: value })}
                options={lgaOptions}
                clearLabel="No LGA"
                disabled={!form.state_id}
                placeholder={form.state_id ? 'Search LGAs…' : 'Select a state first'}
              />
            </div>
          </div>
        </div>

        {user.role === 'cybernet_superadmin' && (
          <p className="flex items-start gap-2 rounded-xl border border-amber-700/40 bg-amber-950/30 px-3.5 py-2.5 text-sm text-amber-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            {isLastSuperAdmin
              ? 'This is a Super Admin account.'
              : 'Changing the role or state of a Super Admin can remove platform access. Proceed with caution.'}
          </p>
        )}
      </div>
    </Modal>
  );
};

const AssignRoleModal: React.FC<{
  user: AdminUser;
  roleOptions: Role[];
  onClose: () => void;
  onSaved: (message: string) => void;
}> = ({ user, roleOptions, onClose, onSaved }) => {
  const queryClient = useQueryClient();
  const [role, setRole] = useState(user.role ?? roleOptions[0]?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () => usersAPI.assignRole(user.id, role),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'access-control-users'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
      onSaved('Role assigned.');
    },
    onError: (err) => setError(errorMessage(err, 'The role could not be assigned.')),
  });

  return (
    <Modal
      title="Assign role"
      subtitle={`${user.name} · currently ${user.role ? labelize(user.role) : 'no role'}`}
      size="sm"
      onClose={onClose}
      closeOnOverlay={!mutation.isPending}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </button>
          <button
            type="button"
            className={primaryButton}
            disabled={mutation.isPending || !role || role === user.role}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            Assign role
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <label className={fieldLabel} htmlFor={`assign-role-${user.id}`}>
          Role
          <select
            id={`assign-role-${user.id}`}
            className={fieldInput}
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            {roleOptions.map((option) => (
              <option key={option.id} value={option.name}>
                {labelize(option.name)}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-slate-400">
          Assigning a role replaces this user&apos;s current role. Permissions are inherited from the role.
        </p>
      </div>
    </Modal>
  );
};

const CreateUserModal: React.FC<{
  roleOptions: Role[];
  onClose: () => void;
  onCreated: (message: string) => void;
}> = ({ roleOptions, onClose, onCreated }) => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: generatePassword(),
    state_id: '',
    lga_id: '',
    role: 'observer',
  });
  const [showPassword, setShowPassword] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const states = useQuery({ queryKey: ['geography', 'states'], queryFn: geographyAPI.states, staleTime: Infinity });
  const lgas = useQuery({ queryKey: ['geography', 'lgas'], queryFn: () => geographyAPI.lgas(), staleTime: Infinity });

  const stateOptions = (states.data ?? []).map((s) => ({ value: String(s.id), label: s.name }));
  const lgaOptions = (lgas.data ?? [])
    .filter((lga: GeoLga) => String(lga.state_id) === form.state_id)
    .map((lga) => ({ value: String(lga.id), label: lga.name }));

  const needsLga = isObserverRole(form.role) || form.role === 'state_admin';

  const mutation = useMutation({
    mutationFn: () =>
      usersAPI.create({
        name: form.name,
        email: form.email,
        phone: form.phone || undefined,
        password: form.password,
        state_id: form.state_id ? Number(form.state_id) : undefined,
        lga_id: form.lga_id ? Number(form.lga_id) : undefined,
        role: form.role,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'access-control-users'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
      onCreated('User created.');
    },
    onError: (err) => setError(errorMessage(err, 'The user could not be created.')),
  });

  return (
    <Modal
      title="New user"
      subtitle="Provision an account and assign its state, LGA, and role."
      onClose={onClose}
      closeOnOverlay={!mutation.isPending}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </button>
          <button
            type="button"
            className={primaryButton}
            disabled={mutation.isPending || !form.name || !form.email || !form.password || !form.role}
            onClick={() => {
              setError(null);
              mutation.mutate();
            }}
          >
            {mutation.isPending && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            Create user
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className={fieldLabel}>
            Full name
            <input
              className={fieldInput}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label className={fieldLabel}>
            Email
            <input
              type="email"
              className={fieldInput}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label className={fieldLabel}>
            Phone
            <input
              className={fieldInput}
              value={form.phone}
              placeholder="Optional"
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </label>
          <div>
            <label className={fieldLabel} htmlFor="create-role">
              Role
            </label>
            <select
              id="create-role"
              className={fieldInput}
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value, lga_id: '' })}
            >
              {roleOptions.map((role) => (
                <option key={role.id} value={role.name}>
                  {labelize(role.name)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={fieldLabel} htmlFor="create-state">
              State
            </label>
            <div className="mt-2">
              <Combobox
                id="create-state"
                ariaLabel="State"
                value={form.state_id}
                onChange={(value) => setForm({ ...form, state_id: value, lga_id: '' })}
                options={stateOptions}
                clearLabel="No state"
                placeholder="Search states…"
              />
            </div>
          </div>
          {needsLga && (
            <div>
              <label className={fieldLabel} htmlFor="create-lga">
                LGA
              </label>
              <div className="mt-2">
                <Combobox
                  id="create-lga"
                  ariaLabel="LGA"
                  value={form.lga_id}
                  onChange={(value) => setForm({ ...form, lga_id: value })}
                  options={lgaOptions}
                  clearLabel="No LGA"
                  disabled={!form.state_id}
                  placeholder={form.state_id ? 'Search LGAs…' : 'Select a state first'}
                />
              </div>
            </div>
          )}
        </div>

        <label className={fieldLabel}>
          Temporary password
          <div className="mt-2 flex gap-2">
            <input
              type={showPassword ? 'text' : 'password'}
              className={`${fieldInput} mt-0 font-mono`}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <button
              type="button"
              className={secondaryButton}
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
            <button
              type="button"
              className={secondaryButton}
              aria-label="Generate password"
              onClick={() => setForm({ ...form, password: generatePassword() })}
            >
              <KeyRound size={15} aria-hidden="true" />
            </button>
          </div>
        </label>
        <p className="text-xs text-slate-400">
          Share this password securely. The user will be prompted to change it on first sign-in.
        </p>
      </div>
    </Modal>
  );
};

const ConfirmDialog: React.FC<{
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  confirmPhrase?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}> = ({ title, message, confirmLabel, confirmPhrase, busy, error, onConfirm, onClose }) => {
  const [typed, setTyped] = useState('');
  const canConfirm = !confirmPhrase || typed.trim() === confirmPhrase;

  return (
    <Modal
      title={title}
      size="sm"
      onClose={onClose}
      closeOnOverlay={!busy}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={dangerButton}
            disabled={!canConfirm || busy}
            onClick={onConfirm}
          >
            {busy && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <div className="text-sm text-slate-300">{message}</div>
        {confirmPhrase && (
          <label className={fieldLabel}>
            Type <span className="font-mono text-rose-300">{confirmPhrase}</span> to confirm
            <input
              className={fieldInput}
              value={typed}
              autoComplete="off"
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
        )}
      </div>
    </Modal>
  );
};

const UsersTab: React.FC<{
  notify: (message: string, tone?: 'success' | 'error') => void;
  onNewUser: () => void;
}> = ({ notify, onNewUser }) => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [stateId, setStateId] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [editTarget, setEditTarget] = useState<AdminUser | null>(null);
  const [assignTarget, setAssignTarget] = useState<AdminUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const debouncedSearch = useDebounced(search);

  const states = useQuery({ queryKey: ['geography', 'states'], queryFn: geographyAPI.states, staleTime: Infinity });
  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: rolesAPI.list });

  const users = useQuery({
    queryKey: ['admin', 'access-control-users', debouncedSearch, stateId, role, status, page],
    queryFn: () =>
      usersAPI.list({
        search: debouncedSearch || undefined,
        state_id: stateId ? Number(stateId) : undefined,
        role: role || undefined,
        status: status || undefined,
        page,
      }),
    placeholderData: keepPreviousData,
  });

  const roleOptions = roles.data?.data ?? [];
  const list = users.data?.data ?? [];
  const totalUsers = users.data?.meta?.total ?? users.data?.total ?? list.length;
  const currentPage = users.data?.meta?.current_page ?? users.data?.current_page ?? page;
  const lastPage = users.data?.meta?.last_page ?? users.data?.last_page ?? 1;

  const hasFilters = Boolean(search || stateId || role || status);
  const resetFilters = () => {
    setSearch('');
    setStateId('');
    setRole('');
    setStatus('');
    setPage(1);
  };

  const stateOptions = (states.data ?? []).map((s) => ({ value: String(s.id), label: s.name }));
  const selectedStateName = states.data?.find((s) => String(s.id) === stateId)?.name;

  const suspendMutation = useMutation({
    mutationFn: (id: number) => usersAPI.suspend(id),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'access-control-users'] });
      const user = list.find((u) => u.id === id);
      notify(user?.status === 'suspended' ? 'User reactivated.' : 'User suspended.');
    },
    onError: (err) => notify(errorMessage(err, 'The status change failed.'), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => usersAPI.destroy(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'access-control-users'] });
      setDeleteTarget(null);
      setDeleteError(null);
      notify('User deleted.');
    },
    onError: (err) => setDeleteError(errorMessage(err, 'The user could not be deleted.')),
  });

  const sortedList = useMemo(() => {
    if (!sortKey) return list;
    const copy = [...list];
    copy.sort((a, b) => {
      const valueOf = (u: AdminUser) =>
        sortKey === 'name' ? u.name : sortKey === 'state' ? u.state_name ?? '' : sortKey === 'role' ? u.role ?? '' : u.status;
      const cmp = valueOf(a).localeCompare(valueOf(b), undefined, { sensitivity: 'base' });
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [list, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const activePageUsers = list.filter((u) => u.status === 'active').length;
  const suspendedPageUsers = list.filter((u) => u.status === 'suspended').length;

  const busyId = suspendMutation.isPending ? suspendMutation.variables : undefined;

  return (
    <>
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email, or user code…"
            aria-label="Search users"
            className="w-full rounded-xl border border-slate-700 bg-slate-800/70 py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
              className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-700 hover:text-white"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:w-auto lg:grid-cols-3">
          <div className="min-w-[200px]">
            <Combobox
              id="filter-state"
              ariaLabel="Filter by state"
              value={stateId}
              onChange={(value) => {
                setStateId(value);
                setPage(1);
              }}
              options={stateOptions}
              clearLabel="All states"
              placeholder={selectedStateName ?? 'All states'}
            />
          </div>
          <select
            aria-label="Filter by role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All roles</option>
            {roleOptions.map((option) => (
              <option key={option.id} value={option.name}>
                {labelize(option.name)}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        {hasFilters && (
          <button type="button" onClick={resetFilters} className={`${secondaryButton} shrink-0`}>
            <RotateCcw size={15} aria-hidden="true" />
            Reset
          </button>
        )}
      </div>

      {/* Summary chips */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total users', value: users.isLoading ? '—' : totalUsers, tone: 'text-white' },
          { label: 'Active on page', value: users.isLoading ? '—' : activePageUsers, tone: 'text-emerald-300' },
          { label: 'Suspended on page', value: users.isLoading ? '—' : suspendedPageUsers, tone: 'text-rose-300' },
          { label: 'Scope', value: selectedStateName ?? 'All states', tone: 'text-indigo-300' },
        ].map((chip) => (
          <div key={chip.label} className="rounded-2xl border border-slate-700/50 bg-slate-900/40 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{chip.label}</p>
            <p className={`mt-1 truncate text-xl font-black ${chip.tone}`}>{chip.value}</p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-700/50 bg-slate-900/40 shadow-xl">
        {users.isError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <CircleAlert className="text-rose-400" size={28} aria-hidden="true" />
            <p className="text-sm font-semibold text-rose-200">
              {errorMessage(users.error, 'Could not load users.')}
            </p>
            <button type="button" className={secondaryButton} onClick={() => void users.refetch()}>
              <RefreshCw size={15} aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="bg-slate-900/70 text-[11px]">
                <tr className="border-b border-slate-800">
                  <SortHeader label="User" sortKey="name" active={sortKey} dir={sortDir} onSort={handleSort} className="px-5 py-4" />
                  <SortHeader label="State" sortKey="state" active={sortKey} dir={sortDir} onSort={handleSort} className="px-5 py-4" />
                  <th scope="col" className="px-5 py-4 font-bold uppercase tracking-widest text-slate-400">LGA</th>
                  <SortHeader label="Role" sortKey="role" active={sortKey} dir={sortDir} onSort={handleSort} className="px-5 py-4" />
                  <SortHeader label="Status" sortKey="status" active={sortKey} dir={sortDir} onSort={handleSort} className="px-5 py-4" />
                  <th scope="col" className="px-5 py-4 text-right font-bold uppercase tracking-widest text-slate-400">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.isLoading &&
                  Array.from({ length: 6 }).map((_, index) => (
                    <tr key={`skeleton-${index}`} className="animate-pulse">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-slate-800" />
                          <div className="space-y-1.5">
                            <div className="h-3 w-32 rounded bg-slate-800" />
                            <div className="h-2.5 w-40 rounded bg-slate-800/70" />
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4"><div className="h-3 w-20 rounded bg-slate-800" /></td>
                      <td className="px-5 py-4"><div className="h-3 w-20 rounded bg-slate-800" /></td>
                      <td className="px-5 py-4"><div className="h-6 w-24 rounded-full bg-slate-800" /></td>
                      <td className="px-5 py-4"><div className="h-6 w-20 rounded-full bg-slate-800" /></td>
                      <td className="px-5 py-4"><div className="ml-auto h-8 w-20 rounded-full bg-slate-800" /></td>
                    </tr>
                  ))}

                {!users.isLoading && sortedList.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-14 text-center">
                      <p className="text-sm font-semibold text-slate-300">
                        {hasFilters ? 'No users match these filters.' : 'No users yet.'}
                      </p>
                      {hasFilters ? (
                        <button type="button" className={`${secondaryButton} mt-4`} onClick={resetFilters}>
                          <RotateCcw size={15} aria-hidden="true" />
                          Reset filters
                        </button>
                      ) : (
                        <button type="button" className={`${primaryButton} mt-4`} onClick={onNewUser}>
                          <Plus size={15} aria-hidden="true" />
                          New user
                        </button>
                      )}
                    </td>
                  </tr>
                )}

                {!users.isLoading &&
                  sortedList.map((user) => (
                    <tr
                      key={user.id}
                      onClick={() => setEditTarget(user)}
                      className="cursor-pointer transition-colors hover:bg-slate-800/50"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-xs font-bold text-white">
                            {initialsOf(user.name)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-white">{user.name}</span>
                            <span className="block truncate text-xs text-slate-400">{user.email}</span>
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-sm capitalize text-slate-300">{user.state_name ?? '—'}</td>
                      <td className="px-5 py-3.5 text-sm capitalize text-slate-300">{user.lga_name ?? '—'}</td>
                      <td className="px-5 py-3.5"><RoleBadge role={user.role} /></td>
                      <td className="px-5 py-3.5"><StatusBadge status={user.status} /></td>
                      <td className="px-5 py-3.5" onClick={(event) => event.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            title="Edit user"
                            aria-label={`Edit ${user.name}`}
                            onClick={() => setEditTarget(user)}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-800/80 text-slate-300 transition-all hover:border-indigo-500 hover:bg-indigo-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          <KebabMenu
                            ariaLabel={`More actions for ${user.name}`}
                            busy={busyId === user.id}
                            items={[
                              {
                                id: 'assign-role',
                                label: 'Assign role',
                                icon: <ShieldPlus size={15} aria-hidden="true" />,
                                onSelect: () => setAssignTarget(user),
                              },
                              {
                                id: 'suspend',
                                label: user.status === 'suspended' ? 'Reactivate user' : 'Suspend user',
                                icon:
                                  user.status === 'suspended' ? (
                                    <UserCheck size={15} aria-hidden="true" />
                                  ) : (
                                    <UserX size={15} aria-hidden="true" />
                                  ),
                                onSelect: () => suspendMutation.mutate(user.id),
                              },
                              {
                                id: 'delete',
                                label: 'Delete user',
                                icon: <Trash2 size={15} aria-hidden="true" />,
                                tone: 'danger' as const,
                                onSelect: () => {
                                  setDeleteError(null);
                                  setDeleteTarget(user);
                                },
                              },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {!users.isError && lastPage > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-400">
          <span>
            Page {currentPage} of {lastPage} · {totalUsers} users
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className={secondaryButton}
              disabled={currentPage <= 1 || users.isFetching}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className={secondaryButton}
              disabled={currentPage >= lastPage || users.isFetching}
              onClick={() => setPage((value) => Math.min(lastPage, value + 1))}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {editTarget && (
        <EditUserModal
          user={editTarget}
          roleOptions={roleOptions}
          onClose={() => setEditTarget(null)}
          onSaved={(message) => {
            setEditTarget(null);
            notify(message);
          }}
        />
      )}
      {assignTarget && (
        <AssignRoleModal
          user={assignTarget}
          roleOptions={roleOptions}
          onClose={() => setAssignTarget(null)}
          onSaved={(message) => {
            setAssignTarget(null);
            notify(message);
          }}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="Delete user"
          confirmLabel="Delete user"
          confirmPhrase={deleteTarget.name}
          busy={deleteMutation.isPending}
          error={deleteError}
          message={
            <>
              This permanently removes <strong className="text-white">{deleteTarget.name}</strong> ({deleteTarget.email}).
              Their incidents, check-ins, and assignments remain in the audit trail. This cannot be undone.
            </>
          }
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
          onClose={() => {
            setDeleteTarget(null);
            setDeleteError(null);
          }}
        />
      )}
    </>
  );
};

/* ────────────────────────────────────────────────────────────────────────────
   Roles & Permissions tab
   ──────────────────────────────────────────────────────────────────────────── */

const chipClass = (selected: boolean): string =>
  selected
    ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-100'
    : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:border-slate-600 hover:text-slate-200';

const RoleFormModal: React.FC<{
  mode: 'create' | 'rename';
  role?: Role;
  roles: Role[];
  onClose: () => void;
  onSaved: (message: string) => void;
}> = ({ mode, role, roles, onClose, onSaved }) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState(role?.name ?? '');
  const [cloneFrom, setCloneFrom] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      if (mode === 'create') {
        const clone = roles.find((r) => String(r.id) === cloneFrom);
        await rolesAPI.create({ name: name.trim(), permissions: clone?.permissions ?? [] });
      } else if (role) {
        await rolesAPI.update(role.id, { name: name.trim() });
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
      onSaved(mode === 'create' ? 'Role created.' : 'Role renamed.');
    },
    onError: (err) => setError(errorMessage(err, 'The role could not be saved.')),
  });

  return (
    <Modal
      title={mode === 'create' ? 'New role' : 'Rename role'}
      subtitle={mode === 'create' ? 'Create a role and optionally clone an existing permission set.' : role?.name}
      size="sm"
      onClose={onClose}
      closeOnOverlay={!mutation.isPending}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </button>
          <button
            type="button"
            className={primaryButton}
            disabled={mutation.isPending || name.trim().length < 2}
            onClick={() => {
              setError(null);
              mutation.mutate();
            }}
          >
            {mutation.isPending && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {mode === 'create' ? 'Create role' : 'Rename'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <label className={fieldLabel}>
          Role name
          <input
            className={fieldInput}
            value={name}
            autoComplete="off"
            placeholder="e.g. regional_auditor"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {mode === 'create' && (
          <label className={fieldLabel}>
            Clone permissions from
            <select className={fieldInput} value={cloneFrom} onChange={(e) => setCloneFrom(e.target.value)}>
              <option value="">Start with no permissions</option>
              {roles.map((option) => (
                <option key={option.id} value={option.id}>
                  {labelize(option.name)} ({option.permissions.length})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </Modal>
  );
};

const RolesTab: React.FC<{ notify: (message: string, tone?: 'success' | 'error') => void }> = ({ notify }) => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [formMode, setFormMode] = useState<'create' | 'rename' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: rolesAPI.list });
  const permissions = useQuery({ queryKey: ['admin', 'permissions'], queryFn: permissionsAPI.list });

  const roleList = roles.data?.data ?? [];
  const allPermissions = permissions.data?.data ?? [];

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roleList;
    return roleList.filter((r) => r.name.toLowerCase().includes(q));
  }, [roleList, search]);

  const selectedRole = useMemo(
    () => roleList.find((r) => r.id === selectedId) ?? null,
    [roleList, selectedId],
  );

  useEffect(() => {
    if (selectedId === null && roleList.length > 0) setSelectedId(roleList[0].id);
  }, [roleList, selectedId]);

  useEffect(() => {
    if (selectedRole) setDraft(new Set(selectedRole.permissions));
  }, [selectedRole]);

  const resourceGroups = useMemo(() => {
    const map = new Map<string, Permission[]>();
    for (const permission of allPermissions) {
      const bucket = map.get(permission.resource) ?? [];
      bucket.push(permission);
      map.set(permission.resource, bucket);
    }
    return Array.from(map.entries())
      .map(([resource, perms]) => ({
        resource,
        perms: [...perms].sort((a, b) => a.action.localeCompare(b.action)),
      }))
      .sort((a, b) => a.resource.localeCompare(b.resource));
  }, [allPermissions]);

  const isSystemRole = selectedRole ? SYSTEM_ROLES.has(selectedRole.name) : false;
  const selectedCount = draft.size;
  const totalCount = allPermissions.length;
  const dirty = selectedRole
    ? Array.from(draft).sort().join('|') !== [...selectedRole.permissions].sort().join('|')
    : false;

  const toggle = (name: string) => {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const toggleResource = (perms: Permission[], selectAll: boolean) => {
    setDraft((prev) => {
      const next = new Set(prev);
      for (const permission of perms) {
        if (selectAll) next.add(permission.name);
        else next.delete(permission.name);
      }
      return next;
    });
  };

  const selectAll = () => setDraft(new Set(allPermissions.map((p) => p.name)));
  const clearAll = () => setDraft(new Set());

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!selectedRole) throw new Error('No role selected');
      return rolesAPI.update(selectedRole.id, { permissions: Array.from(draft) });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
      notify('Permissions saved.');
    },
    onError: (err) => setSaveError(errorMessage(err, 'The permissions could not be saved.')),
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!deleteTarget) throw new Error('No role selected');
      return rolesAPI.destroy(deleteTarget.id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
      setSelectedId(null);
      setDeleteTarget(null);
      setDeleteError(null);
      notify('Role deleted.');
    },
    onError: (err) => setDeleteError(errorMessage(err, 'The role could not be deleted.')),
  });

  const deleteBlockedReason = !selectedRole
    ? ''
    : isSystemRole
      ? 'System roles are reserved and cannot be deleted.'
      : selectedRole.users_count > 0
        ? `This role is assigned to ${selectedRole.users_count} user${selectedRole.users_count === 1 ? '' : 's'}. Reassign them first.`
        : '';

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Roles list */}
        <aside className="hidden flex-col rounded-2xl border border-slate-700/50 bg-slate-900/40 p-4 lg:flex">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">Roles</h2>
            <button type="button" className={primaryButton} onClick={() => setFormMode('create')}>
              <Plus size={15} aria-hidden="true" />
              New role
            </button>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={15} aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search roles…"
              aria-label="Search roles"
              className="w-full rounded-xl border border-slate-700 bg-slate-800/70 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="mt-3 flex-1 space-y-1.5 overflow-y-auto">
            {roles.isLoading && <p className="px-1 py-2 text-sm text-slate-500">Loading roles…</p>}
            {filteredRoles.map((role) => {
              const active = role.id === selectedId;
              const system = SYSTEM_ROLES.has(role.name);
              return (
                <button
                  key={role.id}
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => setSelectedId(role.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-indigo-500/50 bg-indigo-600/20 text-white'
                      : 'border-transparent text-slate-300 hover:border-slate-700 hover:bg-slate-800/60'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                      {system && <Lock size={12} className="shrink-0 text-slate-500" aria-hidden="true" />}
                      {labelize(role.name)}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {role.permissions.length} permissions
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-300">
                    {role.users_count}
                  </span>
                </button>
              );
            })}
            {!roles.isLoading && filteredRoles.length === 0 && (
              <p className="px-1 py-2 text-sm text-slate-500">No roles match that search.</p>
            )}
          </div>
        </aside>

        {/* Role detail */}
        <section className="min-w-0 space-y-5">
          {/* Mobile role picker */}
          <div className="lg:hidden">
            <label className={fieldLabel} htmlFor="role-picker">
              Role
              <select
                id="role-picker"
                className={fieldInput}
                value={selectedId ?? ''}
                onChange={(e) => setSelectedId(Number(e.target.value))}
              >
                {roleList.map((role) => (
                  <option key={role.id} value={role.id}>
                    {labelize(role.name)} ({role.users_count})
                  </option>
                ))}
              </select>
            </label>
            <div className="mt-3 flex justify-end">
              <button type="button" className={primaryButton} onClick={() => setFormMode('create')}>
                <Plus size={15} aria-hidden="true" />
                New role
              </button>
            </div>
          </div>

          {roles.isError ? (
            <div className="rounded-2xl border border-slate-700/50 bg-slate-900/40 p-8 text-center">
              <p className="text-sm font-semibold text-rose-200">{errorMessage(roles.error, 'Could not load roles.')}</p>
              <button type="button" className={`${secondaryButton} mt-4`} onClick={() => void roles.refetch()}>
                <RefreshCw size={15} aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : !selectedRole ? (
            <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/30 p-10 text-center text-sm text-slate-400">
              Select a role to manage its permissions.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-700/50 bg-slate-900/40 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-black text-white">{labelize(selectedRole.name)}</h2>
                    {isSystemRole && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300">
                        <Lock size={11} aria-hidden="true" />
                        System
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-400">
                    {selectedRole.users_count} user{selectedRole.users_count === 1 ? '' : 's'} ·{' '}
                    <span className="font-mono">{selectedRole.name}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className={secondaryButton}
                    disabled={isSystemRole}
                    title={isSystemRole ? 'System roles cannot be renamed' : undefined}
                    onClick={() => setFormMode('rename')}
                  >
                    <Pencil size={15} aria-hidden="true" />
                    Rename
                  </button>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/60 bg-slate-950/40 px-4 py-3">
                <p className="text-sm text-slate-300" role="status">
                  <span className="font-bold text-white">{selectedCount}</span> of {totalCount} permissions selected
                  {dirty && <span className="ml-2 font-semibold text-amber-300">· Unsaved changes</span>}
                </p>
                <div className="flex gap-2">
                  <button type="button" className={secondaryButton} onClick={selectAll}>
                    Select all
                  </button>
                  <button type="button" className={secondaryButton} onClick={clearAll}>
                    Clear all
                  </button>
                </div>
              </div>

              {saveError && <div className="mt-4"><ErrorBanner message={saveError} /></div>}

              {permissions.isLoading ? (
                <p className="mt-5 text-sm text-slate-500">Loading permission catalog…</p>
              ) : (
                <div className="mt-5 space-y-4">
                  {resourceGroups.map(({ resource, perms }) => {
                    const allOn = perms.every((p) => draft.has(p.name));
                    return (
                      <div key={resource} className="rounded-xl border border-slate-700/50 bg-slate-900/40 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs font-bold uppercase tracking-wider text-indigo-300">{labelize(resource)}</p>
                          <button
                            type="button"
                            onClick={() => toggleResource(perms, !allOn)}
                            className="text-xs font-semibold text-slate-400 transition-colors hover:text-white"
                          >
                            {allOn ? 'Clear all' : 'Select all'}
                          </button>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {perms.map((permission) => {
                            const on = draft.has(permission.name);
                            return (
                              <button
                                key={permission.name}
                                type="button"
                                role="checkbox"
                                aria-checked={on}
                                onClick={() => toggle(permission.name)}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${chipClass(on)}`}
                              >
                                {on ? <Check size={12} aria-hidden="true" /> : <Plus size={12} aria-hidden="true" />}
                                {labelize(permission.action)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Sticky save */}
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  className={primaryButton}
                  disabled={!dirty || saveMutation.isPending}
                  onClick={() => {
                    setSaveError(null);
                    saveMutation.mutate();
                  }}
                >
                  {saveMutation.isPending && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
                  Save permissions
                </button>
              </div>

              {/* Danger zone */}
              <div className="mt-6 rounded-xl border border-rose-800/40 bg-rose-950/20 p-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-rose-200">
                  <AlertTriangle size={15} aria-hidden="true" />
                  Danger zone
                </h3>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-slate-400">
                    {deleteBlockedReason || 'Deleting this role is permanent and cannot be undone.'}
                  </p>
                  <button
                    type="button"
                    className={dangerButton}
                    disabled={Boolean(deleteBlockedReason)}
                    title={deleteBlockedReason || undefined}
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(selectedRole);
                    }}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Delete role
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {formMode && (
        <RoleFormModal
          mode={formMode}
          role={formMode === 'rename' ? selectedRole ?? undefined : undefined}
          roles={roleList}
          onClose={() => setFormMode(null)}
          onSaved={(message) => {
            setFormMode(null);
            notify(message);
          }}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="Delete role"
          confirmLabel="Delete role"
          confirmPhrase={deleteTarget.name}
          busy={deleteMutation.isPending}
          error={deleteError}
          message={
            <>
              This permanently deletes the <strong className="text-white">{labelize(deleteTarget.name)}</strong> role and
              removes it from every user. This cannot be undone.
            </>
          }
          onConfirm={() => deleteMutation.mutate()}
          onClose={() => {
            setDeleteTarget(null);
            setDeleteError(null);
          }}
        />
      )}
    </>
  );
};

/* ────────────────────────────────────────────────────────────────────────────
   Page shell
   ──────────────────────────────────────────────────────────────────────────── */

export const AccessControlPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'roles' ? 'roles' : 'users';
  const [createOpen, setCreateOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => setToast({ message, tone });

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const setTab = (next: 'users' | 'roles') => {
    setParams(
      (prev) => {
        const copy = new URLSearchParams(prev);
        if (next === 'users') copy.delete('tab');
        else copy.set('tab', next);
        return copy;
      },
      { replace: true },
    );
  };

  const rolesForCreate = useQuery({ queryKey: ['admin', 'roles'], queryFn: rolesAPI.list });

  const tabClass = (active: boolean): string =>
    `inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors ${
      active ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-100'
    }`;

  return (
    <AdminLayout>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-300">
              <ShieldCheck size={22} aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-3xl font-black tracking-tight text-white">Access Control</h1>
              <p className="mt-1 text-sm text-slate-400">Manage platform users, roles, and permissions.</p>
            </div>
          </div>
          {tab === 'users' && (
            <button type="button" className={primaryButton} onClick={() => setCreateOpen(true)}>
              <Plus size={16} aria-hidden="true" />
              New user
            </button>
          )}
        </div>

        {/* Tabs */}
        <div role="tablist" aria-label="Access control sections" className="inline-flex w-fit rounded-xl border border-slate-700/50 bg-slate-900/60 p-1">
          <button type="button" role="tab" aria-selected={tab === 'users'} className={tabClass(tab === 'users')} onClick={() => setTab('users')}>
            <Users size={16} aria-hidden="true" />
            Users
          </button>
          <button type="button" role="tab" aria-selected={tab === 'roles'} className={tabClass(tab === 'roles')} onClick={() => setTab('roles')}>
            <ShieldCheck size={16} aria-hidden="true" />
            Roles &amp; Permissions
          </button>
        </div>

        <div className="flex flex-col gap-5">
          {tab === 'users' ? (
            <UsersTab notify={notify} onNewUser={() => setCreateOpen(true)} />
          ) : (
            <RolesTab notify={notify} />
          )}
        </div>
      </div>

      {createOpen && (
        <CreateUserModal
          roleOptions={rolesForCreate.data?.data ?? []}
          onClose={() => setCreateOpen(false)}
          onCreated={(message) => {
            setCreateOpen(false);
            notify(message);
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-[70] flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold shadow-2xl ${
            toast.tone === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/90 text-rose-200'
          }`}
        >
          {toast.tone === 'success' ? <Check size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
          {toast.message}
        </div>
      )}
    </AdminLayout>
  );
};

export default AccessControlPage;
