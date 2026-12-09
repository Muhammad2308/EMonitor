import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import api from '../../api';

function getErrorMessage(error: unknown): string {
  const response = (error as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data;
  const firstValidationMessage = response?.errors ? Object.values(response.errors)[0]?.[0] : undefined;
  return firstValidationMessage || response?.message || 'Your invitation could not be accepted. Please contact the platform administrator.';
}

export const AcceptStateAdminInvitationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const mutation = useMutation({
    mutationFn: () => api.post<{ message: string; email: string }>('/auth/accept-state-admin-invitation', {
      token,
      password,
      password_confirmation: passwordConfirmation,
    }),
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10 dark:bg-slate-950">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="rounded-xl bg-blue-50 p-3 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><ShieldCheck size={24} aria-hidden="true" /></span>
          <div>
            <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">ElectionWatch</p>
            <h1 className="text-xl font-bold text-slate-950 dark:text-white">Accept your invitation</h1>
          </div>
        </div>

        {mutation.isSuccess ? (
          <div role="status" className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
              <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Email verified and account activated</p>
                <p className="mt-1 text-sm">{mutation.data.message}</p>
                <p className="mt-1 text-sm">{mutation.data.email}</p>
              </div>
            </div>
            <Link to="/login" className="flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500">Continue to sign in</Link>
          </div>
        ) : !token ? (
          <div role="alert" className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
            <AlertCircle size={19} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>This invitation link is missing its security token. Ask the platform administrator to resend your invitation.</p>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            mutation.mutate();
          }}>
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">
              Verify ownership of your invitation email and activate your State Administrator account by choosing a password.
            </p>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              New password
              <input
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Confirm password
              <input
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={passwordConfirmation}
                onChange={(event) => setPasswordConfirmation(event.target.value)}
                required
              />
            </label>
            {mutation.isError && (
              <div role="alert" className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
                <p>{getErrorMessage(mutation.error)}</p>
              </div>
            )}
            <button type="submit" disabled={mutation.isPending} className="flex min-h-11 w-full items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500">
              {mutation.isPending ? 'Verifying invitation…' : 'Verify email and activate account'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
};
