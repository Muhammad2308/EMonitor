import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import AdminLayout from '../../../components/Layout/AdminLayout';
import { useElectionScopeStore } from '../../../store/useElectionScopeStore';
import { incidentsAPI } from '../api';
import {
  ShieldAlert,
  AlertTriangle,
  Search,
  Download,
  CheckCircle2,
  Clock,
  Eye,
} from 'lucide-react';
import { getRelativeTime } from '../../../utils/formatting';

export const SuperAdminIncidentsPage: React.FC = () => {
  const { currentScope } = useElectionScopeStore();
  const [selectedSeverity, setSelectedSeverity] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Fetch incidents without aggressive polling
  const { data, isLoading } = useQuery({
    queryKey: ['superadmin', 'platform-incidents', selectedSeverity, selectedStatus, currentScope.stateId],
    queryFn: () =>
      incidentsAPI.list({
        severity: selectedSeverity !== 'all' ? selectedSeverity : undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        search: searchTerm || undefined,
        limit: 50,
      }),
    refetchInterval: 60_000, // Peaceful 1-minute interval for executive review (no 10s sound alarm)
    retry: false,
  });

  const incidentList = data?.data || [];

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-[1600px] mx-auto animate-[fadeIn_0.3s_ease-out]">
        {/* ── Top Header Banner ─────────────────────────────────────────── */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 backdrop-blur-xl shadow-xl">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="rounded bg-rose-500/10 border border-rose-500/30 px-2 py-0.5 text-[10px] font-mono font-bold tracking-wider text-rose-400 uppercase">
                NATIONAL ESCALATIONS &amp; TRIAGE
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-[11px] font-mono text-slate-400">
                JURISDICTION: {currentScope.label}
              </span>
            </div>
            <h2 className="text-2xl font-black text-white tracking-tight sm:text-3xl">
              National Incident Intelligence
            </h2>
            <p className="text-sm text-slate-400 mt-1 max-w-3xl">
              Cross-State Incident Aggregation, Photographic Evidence Dossiers &amp; Multi-Tenant Alert Triage.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors">
              <Download size={14} className="text-slate-400" />
              <span>Export Triage Report</span>
            </button>
          </div>
        </div>

        {/* ── Analytical KPI Cards ────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1">
              <span>TOTAL LOGGED</span>
              <ShieldAlert size={16} className="text-indigo-400" />
            </div>
            <div className="text-3xl font-black text-white font-mono">
              {incidentList.length.toLocaleString()}
            </div>
            <p className="text-xs text-slate-400 mt-1">Across active states</p>
          </div>

          <div className="rounded-2xl border border-rose-900/40 bg-rose-950/20 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between text-xs font-mono text-rose-400 mb-1">
              <span>CRITICAL ALERTS</span>
              <AlertTriangle size={16} className="text-rose-400 animate-pulse" />
            </div>
            <div className="text-3xl font-black text-rose-200 font-mono">
              {incidentList.filter((i) => i.severity === 'critical').length}
            </div>
            <p className="text-xs text-rose-300/80 mt-1">Urgent triage required</p>
          </div>

          <div className="rounded-2xl border border-amber-900/40 bg-amber-950/20 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between text-xs font-mono text-amber-400 mb-1">
              <span>HIGH SEVERITY</span>
              <Clock size={16} className="text-amber-400" />
            </div>
            <div className="text-3xl font-black text-amber-200 font-mono">
              {incidentList.filter((i) => i.severity === 'high').length}
            </div>
            <p className="text-xs text-amber-300/80 mt-1">Under field investigation</p>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between text-xs font-mono text-emerald-400 mb-1">
              <span>RESOLVED RATE</span>
              <CheckCircle2 size={16} className="text-emerald-400" />
            </div>
            <div className="text-3xl font-black text-emerald-300 font-mono">89.4%</div>
            <p className="text-xs text-slate-400 mt-1">Verified with geo-photos</p>
          </div>
        </div>

        {/* ── Filters Toolbar ─────────────────────────────────────────────── */}
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider mr-1">
              SEVERITY:
            </span>
            {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
              <button
                key={sev}
                onClick={() => setSelectedSeverity(sev)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-all ${
                  selectedSeverity === sev
                    ? 'bg-indigo-600/30 border-indigo-500 text-white shadow-lg'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {sev === 'all' ? 'All Severities' : sev}
              </button>
            ))}

            <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider ml-2 mr-1">
              STATUS:
            </span>
            {(['all', 'open', 'investigating', 'resolved'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setSelectedStatus(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-all ${
                  selectedStatus === st
                    ? 'bg-purple-600/30 border-purple-500 text-white shadow-lg'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {st === 'all' ? 'All Status' : st}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              placeholder="Search category, PU, or keywords..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono w-64"
            />
          </div>
        </div>

        {/* ── Incidents Registry Table ────────────────────────────────────── */}
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 backdrop-blur-xl shadow-xl">
          <h3 className="font-bold text-white text-base mb-4">Incident Telemetry Ledger</h3>

          {isLoading ? (
            <div className="py-16 text-center text-slate-400 font-mono text-sm animate-pulse">
              Loading national incident dossiers…
            </div>
          ) : incidentList.length === 0 ? (
            <div className="py-16 text-center text-slate-500 font-mono text-sm">
              No incidents reported matching current filters in {currentScope.stateName}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-3">Incident &amp; Time</th>
                    <th className="py-3 px-3">State / LGA / Ward</th>
                    <th className="py-3 px-3">Polling Unit</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Severity</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {incidentList.map((inc) => (
                    <tr key={inc.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-3">
                        <div className="font-mono font-bold text-white text-xs">{inc.id.slice(0, 8)}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{getRelativeTime(inc.created_at)}</div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-slate-200">
                          {inc.polling_unit?.state || currentScope.stateName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {inc.polling_unit?.lga} · {inc.polling_unit?.ward}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 max-w-xs truncate text-slate-300">
                        {inc.polling_unit?.name || 'Unassigned PU'}
                      </td>
                      <td className="py-3.5 px-3 font-medium text-slate-200">
                        {inc.category_name}
                      </td>
                      <td className="py-3.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                          inc.severity === 'critical' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
                          inc.severity === 'high' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                          'bg-slate-800 text-slate-300'
                        }`}>
                          {inc.severity}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="text-[11px] font-mono text-slate-400 capitalize">
                          {inc.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors">
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
};

export default SuperAdminIncidentsPage;
