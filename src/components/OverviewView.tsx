import { ArrowRight, Star, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatIssueCategory,
  formatRelativeTime,
  healthBarClass,
  severityTextClass,
  statusTextClass,
} from '../lib/format.ts';
import type { OverviewData, ProductCategory, ViewId } from '../types.ts';
import { HealthStatusLabel } from './HealthBadge.tsx';

interface OverviewViewProps {
  data: OverviewData;
  isDark: boolean;
  onNavigate: (view: ViewId, options?: { category?: ProductCategory | 'All'; productId?: number }) => void;
}

export function OverviewView({ data, isDark, onNavigate }: OverviewViewProps) {
  const { kpis, statusCounts, categoryHealth, categoryBreakdown, trends, topIssues, watchlisted } = data;
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: isDark ? '#111827' : '#ffffff',
    border: `1px solid ${isDark ? '#273449' : '#e2e8f0'}`,
    borderRadius: '8px',
    color: isDark ? '#f1f5f9' : '#0f172a',
    fontSize: '12px',
  };

  const maxCatReports = Math.max(1, ...categoryBreakdown.map((c) => Number(c.reports)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Ecosystem Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Post-update stability signals across tracked apps, games, and operating systems.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">{statusCounts.Safe} Safe</span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-600 dark:text-amber-400 font-medium">{statusCounts.Caution} Caution</span>
          <span aria-hidden="true">·</span>
          <span className="text-rose-600 dark:text-rose-400 font-medium">{statusCounts.Critical} Critical</span>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <section className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-[#10151d]">
        <button
          type="button"
          onClick={() => onNavigate('catalog')}
          className="px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Tracked Products</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-data text-3xl font-semibold text-slate-900 dark:text-white">
              {kpis.totalProducts}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">3 categories</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('issues')}
          className="px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Critical Issues</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-data text-3xl font-semibold text-rose-600 dark:text-rose-400">
              {kpis.activeCriticalIssues}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{kpis.openIssues} open total</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('compare')}
          className="px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg. Health Score</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-data text-3xl font-semibold text-slate-900 dark:text-white">
              {kpis.avgHealthScore}
            </span>
            <span className="font-mono-data text-xs text-slate-500 dark:text-slate-400">/ 100</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ingest')}
          className="px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Reports Analyzed (24h)</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-data text-3xl font-semibold text-cyan-600 dark:text-cyan-400">
              {kpis.reports24h}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{kpis.totalReports} total</span>
          </div>
        </button>
      </section>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-7 dark:border-slate-800 dark:bg-[#10151d]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Update Stability Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                14-day rolling ecosystem score weighted by report severity and sentiment
              </p>
            </div>
            <span className="font-mono-data text-xs text-slate-500 dark:text-slate-400">Last 14 days</span>
          </div>
          <div className="mt-4 h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="stabilityFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06b6d4" stopOpacity={isDark ? 0.3 : 0.2} />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="stability"
                  name="Health Score"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  fill="url(#stabilityFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-slate-800 dark:bg-[#10151d]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Report Sentiment Volume
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily ingested reports split by classified sentiment
              </p>
            </div>
          </div>
          <div className="mt-4 h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="positive" name="Positive" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                <Bar dataKey="neutral" name="Neutral" stackId="a" fill="#64748b" radius={[0, 0, 0, 0]} />
                <Bar dataKey="negative" name="Negative" stackId="a" fill="#f43f5e" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category Breakdown & Health by Segment */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-slate-800 dark:bg-[#10151d]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Open Issues by Category
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Volume of linked user reports across active issue clusters
          </p>
          <div className="mt-5 space-y-3.5">
            {categoryBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No active issue clusters.</p>
            ) : (
              categoryBreakdown.map((item) => {
                const widthPct = Math.max(8, Math.round((Number(item.reports) / maxCatReports) * 100));
                return (
                  <div key={item.category}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {formatIssueCategory(item.category)}
                      </span>
                      <span className="font-mono-data text-slate-500 dark:text-slate-400">
                        {item.reports} reports · {item.clusters} {item.clusters === 1 ? 'cluster' : 'clusters'}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800/80">
                      <div
                        className="h-full rounded-sm bg-cyan-600 dark:bg-cyan-500 transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-7 dark:border-slate-800 dark:bg-[#10151d]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Health by Segment
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Average latest-release stability across Apps, Games, and Software & OS
              </p>
            </div>
          </div>

          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {categoryHealth.map((seg) => (
              <div
                key={seg.category}
                className="flex flex-col gap-3 py-4 first:pt-2 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {seg.category === 'Software' ? 'Software & OS' : `${seg.category}s`}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {seg.count} tracked
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{seg.safe} safe</span>
                    <span aria-hidden="true">·</span>
                    <span>{seg.caution} caution</span>
                    <span aria-hidden="true">·</span>
                    <span>{seg.critical} critical</span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="w-28 sm:w-36">
                    <div className="mb-1 flex justify-end font-mono-data text-sm font-semibold text-slate-900 dark:text-white">
                      {seg.avgScore}/100
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-sm ${
                          seg.avgScore >= 76
                            ? healthBarClass('Safe')
                            : seg.avgScore >= 48
                              ? healthBarClass('Caution')
                              : healthBarClass('Critical')
                        }`}
                        style={{ width: `${seg.avgScore}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('catalog', { category: seg.category })}
                    className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0 dark:text-cyan-400 dark:hover:text-cyan-300"
                  >
                    Filter
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Active Regressions + Watchlist */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white xl:col-span-8 dark:border-slate-800 dark:bg-[#10151d]">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Top Active Issue Clusters
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Highest-severity regressions grouped across community reports
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('issues')}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline whitespace-nowrap shrink-0 dark:text-cyan-400"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="px-5 py-2.5">Issue</th>
                  <th className="px-3 py-2.5">Product</th>
                  <th className="px-3 py-2.5">Severity</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Reports</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {topIssues.map((issue) => (
                  <tr
                    key={issue.id}
                    onClick={() => onNavigate('issues', { productId: issue.productId })}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/35"
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{issue.title}</div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatIssueCategory(issue.category)} · {issue.affectedPlatforms.join(', ')} ·{' '}
                        {formatRelativeTime(issue.lastSeenAt)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-slate-700 whitespace-nowrap dark:text-slate-300">
                      <div>{issue.productName}</div>
                      <div className="font-mono-data text-xs text-slate-500 dark:text-slate-500">
                        {issue.version}
                      </div>
                    </td>
                    <td className={`px-3 py-3 text-xs capitalize whitespace-nowrap ${severityTextClass(issue.severity)}`}>
                      {issue.severity}
                    </td>
                    <td className={`px-3 py-3 text-xs font-medium whitespace-nowrap ${statusTextClass(issue.status)}`}>
                      {issue.status}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-data text-xs font-semibold text-slate-900 whitespace-nowrap dark:text-white">
                      <span className="inline-flex items-center justify-end gap-1">
                        {issue.trend === 'rising' ? (
                          <TrendingUp className="h-3.5 w-3.5 text-rose-500" />
                        ) : issue.trend === 'declining' ? (
                          <TrendingDown className="h-3.5 w-3.5 text-emerald-500" />
                        ) : null}
                        {issue.reportCount}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white xl:col-span-4 dark:border-slate-800 dark:bg-[#10151d]">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Watchlist Health
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="text-xs font-medium text-cyan-700 hover:underline whitespace-nowrap shrink-0 dark:text-cyan-400"
            >
              Manage
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {watchlisted.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No products watchlisted yet.
              </div>
            ) : (
              watchlisted.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => onNavigate('catalog', { productId: prod.id })}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/35"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {prod.name}
                    </div>
                    <div className="font-mono-data text-xs text-slate-500 dark:text-slate-400">
                      {prod.latestVersion} · {prod.category}
                    </div>
                  </div>
                  <HealthStatusLabel status={prod.healthStatus} score={prod.healthScore} compact />
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
