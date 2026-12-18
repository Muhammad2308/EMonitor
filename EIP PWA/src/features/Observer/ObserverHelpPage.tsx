import React from 'react';
import { Link } from 'react-router-dom';
import { Camera, CircleHelp, MapPin, Radio, RefreshCw, ShieldCheck } from 'lucide-react';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';

const helpItems = [
  {
    icon: MapPin,
    title: 'GPS is unavailable or inaccurate',
    body: 'Turn on Location Services for your phone and allow location access for this browser. Move to an open area, wait for a fresh fix, and check the accuracy value and last-updated time before submitting.',
    action: 'Open check-in map',
    href: '/checkin',
  },
  {
    icon: Camera,
    title: 'Camera or microphone permission',
    body: 'Allow camera or microphone access only when you choose to attach evidence. Recording is visible and user-controlled; it does not continue in the background.',
    action: 'Open incident reporting',
    href: '/checkin',
  },
  {
    icon: RefreshCw,
    title: 'Working without a connection',
    body: 'Items saved offline remain on this device until they can sync. “Queued” does not mean the State Admin has received or reviewed the item. Open My Reports to check delivery and retry failures.',
    action: 'Open My Reports',
    href: '/observer/reports',
  },
  {
    icon: Radio,
    title: 'Location sharing during a field session',
    body: 'Start a session only for the election you are working on. The sharing indicator remains visible while it is active. Stop the session when finished; the last location may remain visible to authorized administrators as a stale/last-seen point.',
    action: 'Open check-in and live session',
    href: '/checkin',
  },
  {
    icon: ShieldCheck,
    title: 'Assignment or verification is blocked',
    body: 'Accept the assignment first. Incident reports and on-site check-in require an approved polling-unit location. Only your State Admin can assign a polling unit or decide whether location evidence is approved.',
    action: 'View assignment',
    href: '/assignment',
  },
];

export const ObserverHelpPage: React.FC = () => (
  <ObserverLayout title="Help & troubleshooting" subtitle="FIELD SUPPORT">
    <div className="mx-auto max-w-3xl space-y-4">
      <section className="rounded-2xl border border-slate-700 bg-[#10213a] p-5 text-white">
        <div className="flex items-start gap-3">
          <CircleHelp className="mt-0.5 shrink-0 text-sky-300" size={22} />
          <div>
            <h2 className="text-lg font-black">Quick field help</h2>
            <p className="mt-1 text-sm leading-5 text-slate-300">Try the matching steps below. If an issue remains, contact your State Admin through your organization’s approved support channel.</p>
          </div>
        </div>
      </section>

      {helpItems.map(({ icon: Icon, title, body, action, href }) => (
        <article key={title} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Icon size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-bold">{title}</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{body}</p>
              <Link to={href} className="mt-3 inline-flex min-h-10 items-center text-sm font-bold text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">{action}</Link>
            </div>
          </div>
        </article>
      ))}
    </div>
  </ObserverLayout>
);
