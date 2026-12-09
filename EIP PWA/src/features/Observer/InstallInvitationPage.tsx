import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, Download, ShieldCheck, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export const InstallInvitationPage: React.FC = () => {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    const timer = window.setTimeout(() => {
      setInstalled(window.matchMedia('(display-mode: standalone)').matches);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const result = await installPrompt.userChoice;
      if (result.outcome === 'accepted') setInstalled(true);
      setInstallPrompt(null);
      setError('');
    } catch (installError) {
      setError(installError instanceof Error ? installError.message : 'The installation prompt could not be opened.');
    }
  };

  const copyInstallLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/install`);
      setCopied(true);
      setError('');
      window.setTimeout(() => setCopied(false), 2500);
    } catch (copyError) {
      setError(copyError instanceof Error ? copyError.message : 'Could not copy the install link. Copy the page address from your browser instead.');
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:py-14">
      <div className="mx-auto max-w-lg">
        <header className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-700 text-xl font-black text-white">E</div>
          <div>
            <p className="font-black tracking-tight">ElectWatch</p>
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">Observer field app</p>
          </div>
        </header>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <ShieldCheck size={24} aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Authorized field access</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">Your election work starts here</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
            Your Observer account is provided by an authorized election administrator. Sign in with the account details you received; new accounts cannot be created from this page.
          </p>

          <div className="mt-6 grid gap-3">
            <Link
              to="/login?next=%2Fdashboard"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Sign in to ElectWatch <ArrowRight size={17} aria-hidden="true" />
            </Link>
            {installPrompt && !installed && (
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Download size={17} aria-hidden="true" /> Install the app
              </button>
            )}
          </div>

          {installed ? (
            <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              <Check size={17} aria-hidden="true" /> ElectWatch is ready on this device.
            </p>
          ) : (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center gap-2 font-bold">
                <Smartphone size={17} aria-hidden="true" /> Add ElectWatch to your home screen
              </div>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-5 text-slate-600 dark:text-slate-300">
                <li><strong>Android:</strong> open this page in Chrome and choose <strong>Install app</strong> or <strong>Add to Home screen</strong> from the browser menu.</li>
                <li><strong>iPhone/iPad:</strong> open this page in Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</li>
              </ol>
            </div>
          )}

          <button
            type="button"
            onClick={() => void copyInstallLink()}
            className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-700 underline-offset-4 hover:underline dark:text-blue-300"
          >
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copied ? 'Install link copied' : 'Copy this install link'}
          </button>
          {error && <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
          <p className="mt-5 border-t border-slate-200 pt-4 text-xs leading-5 text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Use only the secure link sent by your administrator. ElectWatch will never ask you to share your password by email or message.
          </p>
        </section>
      </div>
    </main>
  );
};
