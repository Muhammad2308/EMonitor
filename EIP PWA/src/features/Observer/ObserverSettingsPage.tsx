import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff, MapPin, ShieldCheck, Volume2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { useAuthStore } from '../../store/useAuthStore';
import { getObserverPreferences, saveObserverPreferences, type ObserverPreferences } from './observerPreferences';

const defaults: ObserverPreferences = {
  browserAlerts: false,
  soundAlerts: false,
  keepLocalMovementTrail: false,
};

export const ObserverSettingsPage: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const [preferences, setPreferences] = useState(defaults);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const timer = window.setTimeout(() => {
      try {
        setPreferences(getObserverPreferences(userId));
        setError('');
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Settings could not be loaded.');
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [userId]);

  const persist = (next: ObserverPreferences) => {
    if (!userId) {
      setError('Sign in again to update your settings.');
      return;
    }
    try {
      saveObserverPreferences(userId, next);
      setPreferences(next);
      setSaved(true);
      setError('');
      window.setTimeout(() => setSaved(false), 2500);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Settings could not be saved on this device.');
    }
  };

  const toggleBrowserAlerts = async () => {
    if (typeof Notification === 'undefined') {
      setError('This browser does not support desktop notifications. In-app messages remain available.');
      return;
    }
    try {
      if (!preferences.browserAlerts && Notification.permission !== 'granted') {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          setError('Browser notifications were not enabled. You can still read every update in the in-app inbox.');
          return;
        }
      }
      persist({ ...preferences, browserAlerts: !preferences.browserAlerts });
    } catch (permissionError) {
      setError(permissionError instanceof Error ? permissionError.message : 'Browser notification permission could not be requested.');
    }
  };

  return (
    <ObserverLayout title="Settings & privacy" subtitle="YOUR DEVICE · YOUR CONTROLS">
      <div className="mx-auto max-w-3xl space-y-4">
        <section className="rounded-2xl border border-slate-700 bg-[#10213a] p-5 text-white">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 shrink-0 text-emerald-300" size={21} aria-hidden="true" />
            <div>
              <h2 className="font-bold">Location sharing is off until you start a field session</h2>
              <p className="mt-1 text-sm leading-5 text-slate-300">
                ElectWatch requests location only for a field task you start. You can stop sharing from the live session at any time. No background location collection is used by these settings.
              </p>
              <Link to="/election-monitoring" className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-white/10 px-3 text-sm font-bold text-white hover:bg-white/15">
                Review live-session controls
              </Link>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Notifications</p>
          <h2 className="mt-1 text-lg font-black">Choose how this device alerts you</h2>
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            <SettingToggle
              icon={preferences.browserAlerts ? Bell : BellOff}
              title="Browser alerts while the app is open"
              description={typeof Notification !== 'undefined' && Notification.permission === 'denied'
                ? 'Permission is blocked in browser settings. The in-app inbox continues to work.'
                : 'Show new inbox messages as device notifications while ElectWatch is open. Background push delivery is not configured.'}
              checked={preferences.browserAlerts}
              onChange={() => void toggleBrowserAlerts()}
            />
            <SettingToggle
              icon={Volume2}
              title="Sound for new messages"
              description="Play one short tone for new inbox items while the app is open. Sound is off by default."
              checked={preferences.soundAlerts}
              onChange={() => persist({ ...preferences, soundAlerts: !preferences.soundAlerts })}
            />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Map privacy</p>
          <h2 className="mt-1 text-lg font-black">Movement trail</h2>
          <p className="mt-2 text-sm leading-5 text-slate-600 dark:text-slate-300">
            The service map can draw your movement during the time you keep the map open. This optional trail stays on this device and is cleared when you leave the map; it is not sent to an administrator.
          </p>
          <div className="mt-3">
            <SettingToggle
              icon={MapPin}
              title="Draw my on-device trail while the map is open"
              description="Location is still requested only after you start tracking on the map."
              checked={preferences.keepLocalMovementTrail}
              onChange={() => persist({ ...preferences, keepLocalMovementTrail: !preferences.keepLocalMovementTrail })}
            />
          </div>
          <Link to="/observer/map" className="mt-2 inline-flex min-h-10 items-center text-sm font-bold text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
            Open service map
          </Link>
        </section>

        <div aria-live="polite">
          {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">{error}</p>}
          {saved && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">Preferences saved on this device.</p>}
        </div>
      </div>
    </ObserverLayout>
  );
};

interface SettingToggleProps {
  icon: LucideIcon;
  title: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}

const SettingToggle: React.FC<SettingToggleProps> = ({ icon: Icon, title, description, checked, onChange }) => (
  <div className="flex items-start gap-3 py-4">
    <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
      <Icon size={17} aria-hidden="true" />
    </span>
    <div className="min-w-0 flex-1">
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-400">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      onClick={onChange}
      className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-blue-700' : 'bg-slate-300 dark:bg-slate-700'}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  </div>
);
