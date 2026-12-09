import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import api from '../../api';
import { useAuthStore, type User } from '../../store/useAuthStore';
import { homeRouteForRole } from '../../utils/roles';

export const ForcePasswordChangePage: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const logout = useAuthStore((s) => s.logout);

  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== passwordConfirmation) {
      setError('Password confirmation does not match.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.post<{ user: User }>('/auth/change-initial-password', {
        current_password: currentPassword,
        password,
        password_confirmation: passwordConfirmation,
      });
      updateUser({ ...response.user, must_change_password: false });
      const role = response.user.role || response.user.role_type || user?.role || user?.role_type;
      navigate(homeRouteForRole(role), { replace: true });
    } catch (err: unknown) {
      const data = axios.isAxiosError<{ message?: string; errors?: Record<string, string[]> }>(err)
        ? err.response?.data
        : undefined;
      const firstError = data?.errors ? Object.values(data.errors)[0]?.[0] : undefined;
      setError(firstError || data?.message || 'Unable to update password. Please check your temporary password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
              <ShieldCheck size={22} />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-400">First-Login Security</p>
              <h1 className="text-xl font-bold text-white">Set Your Personal Password</h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login', { replace: true });
            }}
            title="Sign out"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <LogOut size={18} />
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-300">
          Signed in as <strong className="text-white">{user?.name}</strong> ({user?.email}). Replace your temporary password before entering your workspace.
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <label className="block text-sm font-medium text-slate-300">
            Temporary password
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
            />
          </label>

          <label className="block text-sm font-medium text-slate-300">
            New password <span className="text-xs text-slate-500">(minimum 8 characters)</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
            />
          </label>

          <label className="block text-sm font-medium text-slate-300">
            Confirm new password
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={passwordConfirmation}
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-3.5 py-2.5 text-sm text-rose-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-500 disabled:opacity-60"
          >
            {submitting ? <Loader2 size={17} className="animate-spin" /> : <KeyRound size={17} />}
            {submitting ? 'Updating password…' : 'Save Password & Continue'}
          </button>
        </form>
      </section>
    </div>
  );
};
