import React from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Settings2 } from 'lucide-react';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { InboxPanel } from './InboxPanel';

export const ObserverNotificationsPage: React.FC = () => (
  <ObserverLayout title="Inbox" subtitle="ASSIGNMENTS · REVIEWS · UPDATES">
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-700 bg-[#10213a] p-4 text-white sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 text-blue-200">
            <BellRing size={19} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold">Stay up to date</h2>
            <p className="mt-1 text-sm leading-5 text-slate-300">
              New assignments require your response. Location decisions and report updates appear here after the server receives them.
            </p>
            <Link to="/observer/settings" className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-bold text-sky-200 underline-offset-4 hover:underline">
              <Settings2 size={16} aria-hidden="true" /> Notification preferences
            </Link>
          </div>
        </div>
      </section>
      <InboxPanel />
    </div>
  </ObserverLayout>
);
