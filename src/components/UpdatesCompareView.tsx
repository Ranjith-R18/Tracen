import { ArrowDownRight, ArrowUpRight, Minus, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import {
  formatIssueCategory,
  formatShortDate,
  severityTextClass,
  statusTextClass,
} from '../lib/format.ts';
import {
  ALL_RELEASE_TAGS,
  type ComparisonResult,
  type Product,
  type Release,
} from '../types.ts';
import { HealthStatusLabel } from './HealthBadge.tsx';

interface UpdatesCompareViewProps {
  products: Product[];
  initialProductId?: number | null;
  onRefresh: () => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export function UpdatesCompareView({
  products,
  initialProductId = null,
  onRefresh,
  onNotify,
}: UpdatesCompareViewProps) {
  const [selectedProductId, setSelectedProductId] = useState<number>(
    initialProductId ?? products[0]?.id ?? 0,
  );
  const [releases, setReleases] = useState<Release[]>([]);
  const [fromId, setFromId] = useState<number>(0);
  const [toId, setToId] = useState<number>(0);
  const [compareData, setCompareData] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState(false);

  const [showAddRelease, setShowAddRelease] = useState(false);
  const [relVersion, setRelVersion] = useState('');
  const [relDate, setRelDate] = useState(new Date().toISOString().slice(0, 10));
  const [relSummary, setRelSummary] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relTags, setRelTags] = useState<string[]>(['Patch']);
  const [savingRel, setSavingRel] = useState(false);

  useEffect(() => {
    if (initialProductId) {
      setSelectedProductId(initialProductId);
    } else if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].id);
    }
  }, [initialProductId, products, selectedProductId]);

  useEffect(() => {
    if (!selectedProductId) return;
    let cancelled = false;
    setLoading(true);
    apiRequest<{ releases: Release[] }>(`/api/releases?productId=${selectedProductId}`)
      .then((res) => {
        if (cancelled) return;
        const sortedAsc = [...res.releases].sort((a, b) => a.releaseDate.localeCompare(b.releaseDate) || a.id - b.id);
        setReleases(res.releases);
        if (sortedAsc.length >= 2) {
          setFromId(sortedAsc[sortedAsc.length - 2].id);
          setToId(sortedAsc[sortedAsc.length - 1].id);
        } else {
          setFromId(sortedAsc[0]?.id ?? 0);
          setToId(sortedAsc[0]?.id ?? 0);
        }
      })
      .catch(() => {
        if (!cancelled) setReleases([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProductId, products]);

  useEffect(() => {
    if (!selectedProductId || !fromId || !toId) {
      setCompareData(null);
      return;
    }
    let cancelled = false;
    apiRequest<ComparisonResult>(
      `/api/compare?productId=${selectedProductId}&fromReleaseId=${fromId}&toReleaseId=${toId}`,
    )
      .then((res) => {
        if (!cancelled) setCompareData(res);
      })
      .catch(() => {
        if (!cancelled) setCompareData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProductId, fromId, toId, products]);

  function toggleTag(tag: string) {
    setRelTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  }

  async function handleAddRelease(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProductId || !relVersion.trim() || !relSummary.trim()) return;
    setSavingRel(true);
    try {
      const notes = relNotes
        .split('\n')
        .map((n) => n.trim())
        .filter(Boolean);
      const res = await apiRequest<{ release: Release }>('/api/releases', {
        method: 'POST',
        body: JSON.stringify({
          productId: selectedProductId,
          version: relVersion.trim(),
          releaseDate: relDate,
          changelogSummary: relSummary.trim(),
          changelogNotes: notes,
          tags: relTags.length > 0 ? relTags : ['Patch'],
        }),
      });
      setShowAddRelease(false);
      setRelVersion('');
      setRelSummary('');
      setRelNotes('');
      await onRefresh();
      onNotify(`Added release ${res.release.version}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create release', 'error');
    } finally {
      setSavingRel(false);
    }
  }

  const comp = compareData?.comparison;
  const delta = comp?.healthDelta ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Updates & Version Compare
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track version timelines and compare stability, changelogs, and regressions side by side.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddRelease(true)}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-cyan-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-cyan-700 whitespace-nowrap shrink-0 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
        >
          <Plus className="h-4 w-4" />
          Add Release
        </button>
      </div>

      {/* Product & Version Selectors */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-3 dark:border-slate-800 dark:bg-[#10151d]">
        <label className="block">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Product</span>
          <select
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(Number(e.target.value))}
            className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.category})
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Baseline Version (From)</span>
          <select
            value={fromId}
            onChange={(e) => setFromId(Number(e.target.value))}
            disabled={releases.length < 2}
            className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 font-mono-data text-sm text-slate-900 focus:border-cyan-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
          >
            {releases.map((r) => (
              <option key={r.id} value={r.id}>
                {r.version} ({r.healthScore}/100)
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Target Version (To)</span>
          <select
            value={toId}
            onChange={(e) => setToId(Number(e.target.value))}
            disabled={releases.length < 2}
            className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 font-mono-data text-sm text-slate-900 focus:border-cyan-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
          >
            {releases.map((r) => (
              <option key={r.id} value={r.id}>
                {r.version} ({r.healthScore}/100)
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Comparison Panel */}
      {loading ? (
        <div className="h-48 animate-pulse rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10151d]" />
      ) : !comp ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-[#10151d]">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            At least two releases are required for side-by-side comparison.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add another release version for this product to compare health deltas and changelogs.
          </p>
          <button
            type="button"
            onClick={() => setShowAddRelease(true)}
            className="mt-4 rounded-md bg-cyan-600 px-4 py-2 text-xs font-medium text-white hover:bg-cyan-700 dark:bg-cyan-500 dark:text-slate-950"
          >
            Add Second Release
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Delta Summary Bar */}
          <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white md:grid-cols-3 md:divide-x md:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-[#10151d]">
            <div className="p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Health Score Delta</div>
              <div className="mt-1.5 flex items-center gap-2">
                {delta > 0 ? (
                  <ArrowUpRight className="h-5 w-5 text-emerald-500" />
                ) : delta < 0 ? (
                  <ArrowDownRight className="h-5 w-5 text-rose-500" />
                ) : (
                  <Minus className="h-5 w-5 text-slate-400" />
                )}
                <span
                  className={`font-mono-data text-2xl font-bold ${
                    delta > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : delta < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {delta > 0 ? `+${delta}` : delta} pts
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{comp.verdict}</div>
            </div>

            <div className="p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Negative Report Share</div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono-data text-2xl font-bold text-slate-900 dark:text-white">
                  {comp.fromNegRatio}% → {comp.toNegRatio}%
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Change of {comp.negativeRatioDelta > 0 ? `+${comp.negativeRatioDelta}` : comp.negativeRatioDelta} percentage points
              </div>
            </div>

            <div className="p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Issue Delta</div>
              <div className="mt-1.5 flex items-baseline gap-3">
                <span className="font-mono-data text-lg font-semibold text-rose-600 dark:text-rose-400">
                  +{comp.newlyIntroduced.length} new
                </span>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="font-mono-data text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                  {comp.resolvedOrAbsent.length} resolved
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Comparing {comp.fromRelease.version} against {comp.toRelease.version}
              </div>
            </div>
          </div>

          {/* Side-by-Side Release Cards */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {[
              { label: 'Baseline Release', rel: comp.fromRelease },
              { label: 'Target Release', rel: comp.toRelease },
            ].map(({ label, rel }) => (
              <div
                key={`${label}-${rel.id}`}
                className="flex flex-col rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10151d]"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-mono-data text-lg font-bold text-slate-900 dark:text-white">
                    {rel.version}
                  </h2>
                  <HealthStatusLabel
                    status={rel.healthStatus}
                    score={rel.healthScore}
                    label={rel.recommendation}
                    compact
                  />
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Released {formatShortDate(rel.releaseDate)} · {rel.tags.join(', ')} · {rel.reportCount} reports
                </div>

                <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">{rel.changelogSummary}</p>

                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Changelog Notes</div>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {rel.changelogNotes.map((note, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="text-slate-400">–</span>
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-auto pt-4 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono-data">{rel.positiveCount} positive</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-data">{rel.neutralCount} neutral</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-600 dark:text-rose-400 font-mono-data">{rel.negativeCount} negative</span>
                </div>
              </div>
            ))}
          </div>

          {/* Newly Introduced vs Resolved Issues */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10151d]">
              <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold text-rose-600 dark:text-rose-400">
                  Newly Introduced in {comp.toRelease.version} ({comp.newlyIntroduced.length})
                </h3>
              </div>
              {comp.newlyIntroduced.length === 0 ? (
                <p className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400">
                  No new issue clusters introduced in this release.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {comp.newlyIntroduced.map((iss) => (
                    <div key={iss.id} className="px-5 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{iss.title}</span>
                        <span className={`text-xs capitalize shrink-0 ${severityTextClass(iss.severity)}`}>
                          {iss.severity}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatIssueCategory(iss.category)} · {iss.reportCount} reports ·{' '}
                        <span className={statusTextClass(iss.status)}>{iss.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10151d]">
              <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  Resolved or Absent Since {comp.fromRelease.version} ({comp.resolvedOrAbsent.length})
                </h3>
              </div>
              {comp.resolvedOrAbsent.length === 0 ? (
                <p className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400">
                  No baseline issues marked resolved in this comparison.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {comp.resolvedOrAbsent.map((iss) => (
                    <div key={iss.id} className="px-5 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{iss.title}</span>
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                          {iss.status}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatIssueCategory(iss.category)} · {iss.affectedPlatforms.join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Release Timeline Table */}
      <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10151d]">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Release Timeline
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-5 py-2.5">Version</th>
                <th className="px-3 py-2.5">Released</th>
                <th className="px-3 py-2.5">Tags</th>
                <th className="px-3 py-2.5">Health</th>
                <th className="px-5 py-2.5 text-right">Reports / Issues</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {releases.map((rel) => (
                <tr key={rel.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="px-5 py-3">
                    <div className="font-mono-data font-semibold text-slate-900 dark:text-white">{rel.version}</div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 max-w-md truncate">
                      {rel.changelogSummary}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap dark:text-slate-400">
                    {formatShortDate(rel.releaseDate)}
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap dark:text-slate-400">
                    {rel.tags.join(', ')}
                  </td>
                  <td className="px-3 py-3">
                    <HealthStatusLabel status={rel.healthStatus} score={rel.healthScore} compact />
                  </td>
                  <td className="px-5 py-3 text-right font-mono-data text-xs text-slate-600 whitespace-nowrap dark:text-slate-300">
                    {rel.reportCount} / {rel.issueCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Release Modal */}
      {showAddRelease && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close modal"
            onClick={() => setShowAddRelease(false)}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px]"
          />
          <form
            onSubmit={handleAddRelease}
            className="relative z-10 w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#10151d]"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Add Release Update
              </h2>
              <button
                type="button"
                onClick={() => setShowAddRelease(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Version Number</span>
                  <input
                    required
                    type="text"
                    value={relVersion}
                    onChange={(e) => setRelVersion(e.target.value)}
                    placeholder="e.g. 2.21"
                    className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 font-mono-data text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Release Date</span>
                  <input
                    required
                    type="date"
                    value={relDate}
                    onChange={(e) => setRelDate(e.target.value)}
                    className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 font-mono-data text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  />
                </label>
              </div>

              <div>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Release Tags</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ALL_RELEASE_TAGS.map((tag) => {
                    const active = relTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                          active
                            ? 'border-cyan-600 bg-cyan-50 text-cyan-800 dark:border-cyan-500 dark:bg-cyan-500/15 dark:text-cyan-300'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Changelog Summary</span>
                <input
                  required
                  type="text"
                  value={relSummary}
                  onChange={(e) => setRelSummary(e.target.value)}
                  placeholder="Concise summary of the release"
                  className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Detailed Changelog Notes (one per line)
                </span>
                <textarea
                  rows={4}
                  value={relNotes}
                  onChange={(e) => setRelNotes(e.target.value)}
                  placeholder={'Fixed DX12 pipeline compilation crash\nReduced memory footprint on idle'}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                />
              </label>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddRelease(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRel}
                className="rounded-md bg-cyan-600 px-4 py-2 text-xs font-medium text-white hover:bg-cyan-700 disabled:opacity-60 dark:bg-cyan-500 dark:text-slate-950"
              >
                {savingRel ? 'Saving...' : 'Publish Release'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
