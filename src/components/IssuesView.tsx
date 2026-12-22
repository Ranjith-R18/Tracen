import { ChevronDown, ChevronUp, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import {
  formatIssueCategory,
  formatRelativeTime,
  severityTextClass,
  statusTextClass,
} from '../lib/format.ts';
import {
  ALL_ISSUE_CATEGORIES,
  type DetectedIssue,
  type FeedbackReport,
  type IssueStatus,
  type Product,
  type Severity,
} from '../types.ts';

interface IssuesViewProps {
  issues: DetectedIssue[];
  products: Product[];
  initialProductId?: number | null;
  onRefresh: () => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const STATUS_OPTIONS: IssueStatus[] = ['Investigating', 'Confirmed', 'Mitigated', 'Resolved'];

export function IssuesView({
  issues,
  products,
  initialProductId = null,
  onRefresh,
  onNotify,
}: IssuesViewProps) {
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [severityFilter, setSeverityFilter] = useState<Severity | 'All'>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [productFilter, setProductFilter] = useState<string>(initialProductId ? String(initialProductId) : 'All');
  const [search, setSearch] = useState('');

  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [linkedReports, setLinkedReports] = useState<Record<number, FeedbackReport[]>>({});

  useEffect(() => {
    if (initialProductId) {
      setProductFilter(String(initialProductId));
    }
  }, [initialProductId]);

  const filtered = issues.filter((i) => {
    if (statusFilter !== 'All' && i.status !== statusFilter) return false;
    if (severityFilter !== 'All' && i.severity !== severityFilter) return false;
    if (categoryFilter !== 'All' && i.category !== categoryFilter) return false;
    if (productFilter !== 'All' && String(i.productId) !== productFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        i.title.toLowerCase().includes(q) ||
        i.summary.toLowerCase().includes(q) ||
        (i.productName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function toggleExpand(issueId: number) {
    if (expandedId === issueId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(issueId);
    if (!linkedReports[issueId]) {
      try {
        const res = await apiRequest<{ reports: FeedbackReport[] }>(`/api/issues/${issueId}/reports`);
        setLinkedReports((prev) => ({ ...prev, [issueId]: res.reports }));
      } catch {
        setLinkedReports((prev) => ({ ...prev, [issueId]: [] }));
      }
    }
  }

  async function handleStatusChange(issueId: number, status: IssueStatus) {
    try {
      await apiRequest(`/api/issues/${issueId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      onNotify(`Issue status updated to ${status}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Detected Issue Clusters
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Automatically grouped anomaly clusters from post-update feedback reports. Expand any row to inspect raw reports.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10151d]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800/70">
            {['All', ...STATUS_OPTIONS].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === s
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-[#171f2c] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="relative flex-1 lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search issue clusters..."
              className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as Severity | 'All')}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-slate-200"
          >
            <option value="All">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            aria-label="Filter by issue category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-slate-200"
          >
            <option value="All">All Categories</option>
            {ALL_ISSUE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {formatIssueCategory(c)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by product"
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-slate-200"
          >
            <option value="All">All Products</option>
            {products.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>

          <span className="ml-auto font-mono-data text-xs text-slate-500 dark:text-slate-400">
            {filtered.length} clusters
          </span>
        </div>
      </div>

      {/* Issue Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10151d]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No issue clusters match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="w-10 px-4 py-3" />
                  <th className="px-3 py-3">Cluster & Summary</th>
                  <th className="px-3 py-3">Product / Build</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Severity</th>
                  <th className="px-3 py-3 text-right">Reports</th>
                  <th className="px-4 py-3">Resolution Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {filtered.map((issue) => {
                  const isOpen = expandedId === issue.id;
                  const reports = linkedReports[issue.id];

                  return (
                    <Fragment key={issue.id}>
                      <tr className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-3 align-top">
                          <button
                            type="button"
                            onClick={() => toggleExpand(issue.id)}
                            aria-label={isOpen ? 'Collapse linked reports' : 'Expand linked reports'}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <button
                            type="button"
                            onClick={() => toggleExpand(issue.id)}
                            className="text-left font-medium text-slate-900 hover:text-cyan-700 dark:text-white dark:hover:text-cyan-400"
                          >
                            {issue.title}
                          </button>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{issue.summary}</p>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-500">
                            {issue.affectedPlatforms.join(', ')} · First seen {formatRelativeTime(issue.firstSeenAt)} · Last seen {formatRelativeTime(issue.lastSeenAt)}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          <div className="text-sm text-slate-800 dark:text-slate-200">{issue.productName}</div>
                          <div className="font-mono-data text-xs text-slate-500 dark:text-slate-400">
                            {issue.version}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top text-xs text-slate-600 whitespace-nowrap dark:text-slate-300">
                          {formatIssueCategory(issue.category)}
                        </td>
                        <td className={`px-3 py-3 align-top text-xs capitalize whitespace-nowrap ${severityTextClass(issue.severity)}`}>
                          {issue.severity}
                        </td>
                        <td className="px-3 py-3 align-top text-right font-mono-data text-xs font-semibold text-slate-900 whitespace-nowrap dark:text-white">
                          <span className="inline-flex items-center justify-end gap-1">
                            {issue.trend === 'rising' ? (
                              <TrendingUp className="h-3.5 w-3.5 text-rose-500" />
                            ) : issue.trend === 'declining' ? (
                              <TrendingDown className="h-3.5 w-3.5 text-emerald-500" />
                            ) : null}
                            {issue.reportCount}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <select
                            aria-label={`Status for ${issue.title}`}
                            value={issue.status}
                            onChange={(e) => handleStatusChange(issue.id, e.target.value as IssueStatus)}
                            className={`h-8 rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-medium focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] ${statusTextClass(issue.status)}`}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>

                      {isOpen && (
                        <tr className="bg-slate-50/70 dark:bg-[#0b0f16]">
                          <td colSpan={7} className="px-6 py-4">
                            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Linked Community Reports
                            </div>
                            {!reports ? (
                              <div className="mt-2 h-10 animate-pulse rounded bg-slate-200/70 dark:bg-slate-800/60" />
                            ) : reports.length === 0 ? (
                              <p className="mt-1.5 text-xs text-slate-500">No linked reports found.</p>
                            ) : (
                              <div className="mt-2.5 divide-y divide-slate-200 dark:divide-slate-800">
                                {reports.map((rep) => (
                                  <div key={rep.id} className="py-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                      <span className="font-medium text-slate-900 dark:text-slate-100">
                                        {rep.title}
                                      </span>
                                      <span className="text-slate-500 dark:text-slate-400">
                                        {rep.source} · {rep.platform} · @{rep.author} · {formatRelativeTime(rep.createdAt)} · {rep.analysisEngine}
                                      </span>
                                    </div>
                                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                      {rep.content}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
