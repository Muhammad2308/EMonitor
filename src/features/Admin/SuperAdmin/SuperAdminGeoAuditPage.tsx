import React from 'react';
import AdminLayout from '../../../components/Layout/AdminLayout';
import { ShieldAlert } from 'lucide-react';

export const SuperAdminGeoAuditPage: React.FC = () => (
  <AdminLayout>
    <main className="mx-auto max-w-4xl space-y-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-slate-100">
      <div className="flex items-center gap-3">
        <ShieldAlert className="text-amber-400" aria-hidden="true" />
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300">Platform geo audit</p>
          <h1 className="text-2xl font-bold">Tenant evidence access</h1>
        </div>
      </div>
      <p className="text-sm leading-6 text-slate-300">
        The current backend has no platform-wide polling-unit audit endpoint. Tenant location submissions, observer positions,
        and evidence remain private by default. Do not use an organization-wide map or export until a tenant-scoped,
        time-limited support grant is checked and audited by the API.
      </p>
      <p className="rounded-xl border border-slate-700 bg-slate-950/50 p-4 text-sm text-slate-400">
        State administrators can review polling-unit submissions in their authorized state or LGA scope.
      </p>
    </main>
  </AdminLayout>
);

export default SuperAdminGeoAuditPage;
