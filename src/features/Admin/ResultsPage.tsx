import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  ScrollText,
  Search,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import AdminLayout from '../../components/Layout/AdminLayout';
import { Alert, Badge, Button, ImageLightbox } from '../../components/UI';
import { formatDateTime } from '../../utils/formatting';
import {
  electionResultsAPI,
  type ElectionResult,
  type ElectionResultStatus,
} from '../Results/api';

type TabId = 'all' | ElectionResultStatus;

const TABS: { id: TabId; label: string }[] = [
  { id: 'all', label: 'All Results' },
  { id: 'pending', label: 'Pending Verification' },
  { id: 'verified', label: 'Verified' },
  { id: 'rejected', label: 'Rejected' },
];

const statusVariant: Record<ElectionResultStatus, 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  verified: 'success',
  rejected: 'danger',
};

interface ApiErrorData {
  errors?: Record<string, string[]>;
  message?: string;
}

const extractError = (err: unknown): string => {
  const data = axios.isAxiosError<ApiErrorData>(err) ? err.response?.data : undefined;
  if (data?.errors) {
    const first = Object.values(data.errors)[0];
    if (first?.[0]) return first[0];
  }
  return data?.message ?? (err instanceof Error ? err.message : 'Action failed. Try again.');
};

const normalizeApiPath = (url: string): string => {
  const apiIndex = url.indexOf('/api/v1');
  if (apiIndex !== -1) return url.slice(apiIndex + '/api/v1'.length);
  return url;
};

const fmt = (value: number | null | undefined): string =>
  value === null || value === undefined ? '—' : value.toLocaleString();

const ResultPhoto: React.FC<{ url: string; label: string }> = ({ url, label }) => {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    electionResultsAPI
      .photoBlob(normalizeApiPath(url))
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  if (failed) {
    return (
      <div className="flex h-40 w-full items-center justify-center rounded-lg border border-slate-700/50 bg-slate-900/40 px-2 text-center text-[10px] text-slate-500">
        No photo
      </div>
    );
  }
  if (!src) {
    return <div className="h-40 w-full animate-pulse rounded-lg bg-slate-800/60" aria-label={`Loading ${label}`} />;
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group block h-full w-full" aria-label={`Open ${label}`}>
        <img src={src} alt={label} className="h-40 w-full rounded-lg border border-slate-700/50 object-cover transition-colors group-hover:border-blue-500/50" />
      </button>
      {open && <ImageLightbox src={src} alt={label} caption={label} onClose={() => setOpen(false)} />}
    </>
  );
};

interface VerifyModalProps {
  result: ElectionResult;
  onClose: () => void;
}

const VerifyModal: React.FC<VerifyModalProps> = ({ result, onClose }) => {
  const queryClient = useQueryClient();
  const [accredited, setAccredited] = useState(result.totals.accredited_voters !== null ? String(result.totals.accredited_voters) : '');
  const [valid, setValid] = useState(result.totals.total_valid_votes !== null ? String(result.totals.total_valid_votes) : '');
  const [rejected, setRejected] = useState(result.totals.rejected_ballots !== null ? String(result.totals.rejected_ballots) : '');
  const [cast, setCast] = useState(result.totals.total_votes_cast !== null ? String(result.totals.total_votes_cast) : '');
  const [note, setNote] = useState(result.review_note ?? '');
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toNumber = (value: string): number | null => {
    if (value.trim() === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
  };

  const confirmVerify = () => {
    setError(null);
    const validN = toNumber(valid);
    const rejectedN = toNumber(rejected);
    const castN = toNumber(cast);
    if (validN === null || rejectedN === null || castN === null) {
      setError('Total valid votes, rejected ballots and total votes cast are required.');
      return;
    }
    verify.mutate({
      accredited_voters: toNumber(accredited),
      total_valid_votes: validN,
      rejected_ballots: rejectedN,
      total_votes_cast: castN,
      review_note: note.trim() || undefined,
    });
  };

  const confirmReject = () => {
    setError(null);
    if (note.trim().length < 5) {
      setError('Add a short reason (at least 5 characters) so the submitter can re-upload.');
      return;
    }
    reject.mutate(note.trim());
  };

  const verify = useMutation({
    mutationFn: (payload: Parameters<typeof electionResultsAPI.verify>[1]) => electionResultsAPI.verify(result.id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'election-results'] });
      onClose();
    },
    onError: (err) => setError(extractError(err)),
  });

  const reject = useMutation({
    mutationFn: (reason: string) => electionResultsAPI.reject(result.id, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'election-results'] });
      onClose();
    },
    onError: (err) => setError(extractError(err)),
  });

  const busy = verify.isPending || reject.isPending;

  const inputClass =
    'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-white';

  return (
    <div className="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="my-6 w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <ScrollText size={18} className="text-blue-500" /> EC08 Result Verification
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {result.polling_unit?.name} · <span className="font-mono">{result.polling_unit?.pu_code}</span>
              {result.polling_unit?.ward_name && ` · ${result.polling_unit.ward_name}`}
              {result.polling_unit?.lga_name && ` · ${result.polling_unit.lga_name}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-5 p-5">
          <section className="flex flex-col gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Camera size={14} /> Uploaded EC08 photo(s)
            </h3>
            {(result.photos ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No photos attached.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {(result.photos ?? []).map((photo, index) => (
                  <li key={photo.id}>
                    <ResultPhoto url={photo.url} label={`EC08 photo ${index + 1}`} />
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[11px] text-slate-500">
              Submitted by {result.submitter?.name ?? '—'} · {formatDateTime(result.captured_at)}
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <BarChart3 size={14} /> Summary totals from the EC08 sheet
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Accredited voters</span>
                <input type="number" min={0} value={accredited} onChange={(e) => setAccredited(e.target.value)} className={inputClass} placeholder="0" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total valid votes</span>
                <input type="number" min={0} value={valid} onChange={(e) => setValid(e.target.value)} className={inputClass} placeholder="0" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Rejected ballots</span>
                <input type="number" min={0} value={rejected} onChange={(e) => setRejected(e.target.value)} className={inputClass} placeholder="0" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total votes cast</span>
                <input type="number" min={0} value={cast} onChange={(e) => setCast(e.target.value)} className={inputClass} placeholder="0" />
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Review note (optional for verify · required to reject)</span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-white"
                placeholder="Verification note or reason for rejection"
              />
            </label>
          </section>

          {error && <Alert variant="error" title="Action failed">{error}</Alert>}

          {rejecting ? (
            <div className="flex flex-col gap-3 rounded-xl border border-rose-500/30 bg-rose-950/10 p-4 sm:flex-row sm:items-center sm:justify-between dark:bg-rose-950/20">
              <p className="text-xs text-rose-600 dark:text-rose-300">
                Reject this EC08 result? The submitter will be notified to re-upload.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRejecting(false)}
                  disabled={busy}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <Button type="button" variant="danger" onClick={confirmReject} disabled={busy} isLoading={reject.isPending} className="min-w-32">
                  Confirm reject
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setRejecting(true)}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ThumbsDown size={15} /> Reject
              </button>
              <Button type="button" variant="primary" onClick={confirmVerify} disabled={busy} isLoading={verify.isPending} className="min-w-40">
                <ThumbsUp size={15} /> Verify &amp; record totals
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ResultsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<TabId>('all');
  const [search, setSearch] = useState('');

  const statusParam = tab === 'all' ? undefined : tab;
  const results = useQuery({
    queryKey: ['admin', 'election-results', statusParam],
    queryFn: () => electionResultsAPI.list(statusParam ? { status: statusParam } : undefined),
    refetchInterval: 60_000,
  });

  const deepLinkId = searchParams.get('result');
  const allResults = results.data?.data ?? [];

  const openResult = useMemo(() => {
    if (!deepLinkId) return null;
    const id = Number(deepLinkId);
    return allResults.find((r) => r.id === id) ?? null;
  }, [deepLinkId, allResults]);

  const closeModal = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('result');
    setSearchParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return allResults;
    return allResults.filter((r) =>
      [r.polling_unit?.name, r.polling_unit?.pu_code, r.polling_unit?.ward_name, r.polling_unit?.lga_name, r.submitter?.name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [allResults, search]);

  const meta = results.data?.meta;
  const totals = meta?.totals ?? { accredited_voters: 0, total_valid_votes: 0, rejected_ballots: 0, total_votes_cast: 0 };
  const counts = meta?.counts ?? { total: 0, pending: 0, verified: 0, rejected: 0 };

  const summaryCards: { label: string; value: number; accent: string }[] = [
    { label: 'Total votes cast', value: totals.total_votes_cast, accent: 'text-blue-600 dark:text-blue-400' },
    { label: 'Total valid votes', value: totals.total_valid_votes, accent: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Accredited voters', value: totals.accredited_voters, accent: 'text-indigo-600 dark:text-indigo-400' },
    { label: 'Rejected ballots', value: totals.rejected_ballots, accent: 'text-rose-600 dark:text-rose-400' },
  ];

  const tabCount = (id: TabId): number =>
    id === 'all' ? counts.total : id === 'pending' ? counts.pending : id === 'verified' ? counts.verified : counts.rejected;

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
            <BarChart3 size={20} className="text-blue-500" /> Election Results (EC08)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Verify uploaded EC08 summary sheets, record each polling unit's totals, and accumulate them across your state.
          </p>
        </header>

        {/* Accumulated totals */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {summaryCards.map((card) => (
            <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/50">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{card.label}</p>
              <p className={`mt-1 font-mono text-2xl font-bold ${card.accent}`}>{card.value.toLocaleString()}</p>
            </div>
          ))}
        </section>
        <p className="-mt-3 text-[11px] text-slate-500">
          Accumulated from {counts.verified} verified polling unit{counts.verified === 1 ? '' : 's'} in your scope.
        </p>

        {/* Tabs + search */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                  <span className="rounded-full bg-slate-200 px-1.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {tabCount(item.id)}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search polling unit or agent"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900/50 dark:text-white"
            />
          </div>
        </div>

        {results.isLoading && (
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/50">
            <Loader2 size={16} className="animate-spin" /> Loading results…
          </div>
        )}

        {results.isError && (
          <Alert variant="error" title="Could not load results">{extractError(results.error)}</Alert>
        )}

        {!results.isLoading && filtered.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <ScrollText size={28} className="mx-auto text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">No EC08 results here yet</p>
            <p className="mt-1 text-xs text-slate-500">Uploaded polling unit results will appear here for verification.</p>
          </div>
        )}

        {!results.isLoading && filtered.length > 0 && (
          <ul className="flex flex-col gap-3">
            {filtered.map((r) => (
              <li
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <MapPin size={15} className="shrink-0 text-blue-500" />
                      <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">{r.polling_unit?.name ?? 'Polling unit'}</span>
                      <span className="font-mono text-[11px] text-slate-500">{r.polling_unit?.pu_code}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      {r.polling_unit?.ward_name && <span>Ward: {r.polling_unit.ward_name}</span>}
                      {r.polling_unit?.lga_name && <span>LGA: {r.polling_unit.lga_name}</span>}
                      <span className="inline-flex items-center gap-1"><Clock size={11} /> {formatDateTime(r.captured_at)}</span>
                      {r.submitter?.name && <span>By {r.submitter.name}</span>}
                    </div>
                  </div>
                  <Badge variant={statusVariant[r.status]}>{r.status === 'pending' ? 'Pending' : r.status}</Badge>
                </div>

                {r.status === 'verified' && (
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/40">
                    <div><span className="block text-[10px] uppercase tracking-wider text-slate-500">Accredited</span><span className="font-mono font-semibold text-slate-900 dark:text-white">{fmt(r.totals.accredited_voters)}</span></div>
                    <div><span className="block text-[10px] uppercase tracking-wider text-slate-500">Valid</span><span className="font-mono font-semibold text-slate-900 dark:text-white">{fmt(r.totals.total_valid_votes)}</span></div>
                    <div><span className="block text-[10px] uppercase tracking-wider text-slate-500">Rejected</span><span className="font-mono font-semibold text-slate-900 dark:text-white">{fmt(r.totals.rejected_ballots)}</span></div>
                    <div><span className="block text-[10px] uppercase tracking-wider text-slate-500">Cast</span><span className="font-mono font-semibold text-slate-900 dark:text-white">{fmt(r.totals.total_votes_cast)}</span></div>
                  </div>
                )}

                {r.status === 'rejected' && r.review_note && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-300">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                    <span><strong>Rejected:</strong> {r.review_note}</span>
                  </div>
                )}

                {r.status === 'pending' && (
                  <div className="mt-3 flex justify-end">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        const next = new URLSearchParams(searchParams);
                        next.set('result', String(r.id));
                        setSearchParams(next, { replace: true });
                      }}
                    >
                      <CheckCircle2 size={15} /> Review &amp; verify
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {openResult && <VerifyModal result={openResult} onClose={closeModal} />}
    </AdminLayout>
  );
};

export default ResultsPage;
