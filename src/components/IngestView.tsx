import { Play, Send, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import { formatIssueCategory, formatRelativeTime, severityTextClass } from '../lib/format.ts';
import {
  ALL_PLATFORMS,
  ALL_SOURCES,
  type FeedbackReport,
  type Product,
  type Release,
} from '../types.ts';
import { HealthStatusLabel } from './HealthBadge.tsx';

interface IngestViewProps {
  products: Product[];
  aiMode: 'gemini' | 'heuristic';
  initialProductId?: number | null;
  onRefresh: () => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

type TabId = 'manual' | 'bulk' | 'simulate';

const SAMPLE_JSON = JSON.stringify(
  [
    {
      title: 'Frame rate drops after enabling HDR',
      content: 'Seeing noticeable FPS drop and microstutter on dual monitor HDR after the update.',
      platform: 'Windows',
      source: 'Steam',
      author: 'bench_sample',
    },
    {
      title: 'App crashes opening settings pane',
      content: 'Hard crash to desktop whenever clicking audio preferences on the latest build.',
      platform: 'macOS',
      source: 'Reddit',
      author: 'mac_tester',
    },
    {
      title: 'Noticeably faster startup time',
      content: 'Update feels very stable and snappy with zero crashes so far.',
      platform: 'Windows',
      source: 'Vendor Forum',
      author: 'happy_user',
    },
  ],
  null,
  2,
);

const SAMPLE_CSV = `title,content,platform,source,author
Memory leak overnight,"RAM climbs past 4GB when idling in system tray.",Windows,Reddit,ram_check
Audio crackle on headset,"Bluetooth headphones crackle during calls since update.",macOS,Vendor Forum,audio_qa
Smooth stable patch,"Clean update with lower CPU usage and zero crashes.",Linux,GitHub,lin_dev`;

export function IngestView({
  products,
  aiMode,
  initialProductId = null,
  onRefresh,
  onNotify,
}: IngestViewProps) {
  const [tab, setTab] = useState<TabId>('manual');
  const [productId, setProductId] = useState<number>(initialProductId ?? products[0]?.id ?? 0);
  const [releases, setReleases] = useState<Release[]>([]);
  const [releaseId, setReleaseId] = useState<number>(0);

  // Manual form
  const [source, setSource] = useState<string>('Reddit');
  const [platform, setPlatform] = useState<string>('Windows');
  const [author, setAuthor] = useState<string>('qa_analyst');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Bulk form
  const [bulkFormat, setBulkFormat] = useState<'json' | 'csv'>('json');
  const [bulkPayload, setBulkPayload] = useState(SAMPLE_JSON);
  const [importing, setImporting] = useState(false);

  // Simulator
  const [simTargetMode, setSimTargetMode] = useState<'random' | 'selected'>('selected');
  const [simCount, setSimCount] = useState(3);
  const [simBias, setSimBias] = useState<'mixed' | 'regression' | 'positive'>('regression');
  const [simulating, setSimulating] = useState(false);

  // Output feed
  const [recentReports, setRecentReports] = useState<FeedbackReport[]>([]);
  const [lastOutcome, setLastOutcome] = useState<{
    message: string;
    score: number;
    status: 'Safe' | 'Caution' | 'Critical';
    recommendation: string;
    engine?: string;
  } | null>(null);

  useEffect(() => {
    if (initialProductId) {
      setProductId(initialProductId);
    } else if (!productId && products.length > 0) {
      setProductId(products[0].id);
    }
  }, [initialProductId, products, productId]);

  useEffect(() => {
    if (!productId) return;
    let cancelled = false;
    apiRequest<{ releases: Release[] }>(`/api/releases?productId=${productId}`)
      .then((res) => {
        if (cancelled) return;
        setReleases(res.releases);
        setReleaseId(res.releases[0]?.id ?? 0);
      })
      .catch(() => {
        if (!cancelled) setReleases([]);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  async function loadRecentReports() {
    try {
      const res = await apiRequest<{ reports: FeedbackReport[] }>('/api/reports?limit=12');
      setRecentReports(res.reports);
    } catch {
      // ignore transient error
    }
  }

  useEffect(() => {
    loadRecentReports();
  }, []);

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!productId || !releaseId || !title.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        report: FeedbackReport;
        alertCreated: boolean;
        updatedHealth: { score: number; status: 'Safe' | 'Caution' | 'Critical'; recommendation: string };
      }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          releaseId,
          source,
          platform,
          author: author.trim() || 'community_user',
          title: title.trim(),
          content: content.trim(),
        }),
      });
      setTitle('');
      setContent('');
      setLastOutcome({
        message: `Classified as ${res.report.sentiment} · ${formatIssueCategory(res.report.issueCategory)} (${res.report.severity})${res.alertCreated ? ' — Alert triggered' : ''}`,
        score: res.updatedHealth.score,
        status: res.updatedHealth.status,
        recommendation: res.updatedHealth.recommendation,
        engine: res.report.analysisEngine,
      });
      await Promise.all([onRefresh(), loadRecentReports()]);
      onNotify('Feedback report analyzed and saved.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit report', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    if (!productId || !releaseId || !bulkPayload.trim()) return;
    setImporting(true);
    try {
      const res = await apiRequest<{
        importedCount: number;
        alertsTriggered: number;
        updatedHealth: { score: number; status: 'Safe' | 'Caution' | 'Critical'; recommendation: string };
      }>('/api/reports/bulk', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          releaseId,
          format: bulkFormat,
          payload: bulkPayload,
        }),
      });
      setLastOutcome({
        message: `Imported ${res.importedCount} reports (${res.alertsTriggered} ${res.alertsTriggered === 1 ? 'alert' : 'alerts'} triggered).`,
        score: res.updatedHealth.score,
        status: res.updatedHealth.status,
        recommendation: res.updatedHealth.recommendation,
      });
      await Promise.all([onRefresh(), loadRecentReports()]);
      onNotify(`Imported and analyzed ${res.importedCount} reports.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk import failed', 'error');
    } finally {
      setImporting(false);
    }
  }

  async function handleSimulate() {
    setSimulating(true);
    try {
      const body =
        simTargetMode === 'selected' && productId
          ? { productId, releaseId: releaseId || undefined, count: simCount, bias: simBias }
          : { count: simCount, bias: simBias };

      const res = await apiRequest<{
        simulatedCount: number;
        alertsTriggered: number;
        results: Array<{
          report: FeedbackReport;
          alertCreated: boolean;
          updatedHealth: { score: number; status: 'Safe' | 'Caution' | 'Critical'; recommendation: string };
        }>;
      }>('/api/simulate', {
        method: 'POST',
        body: JSON.stringify(body),
      });

      const last = res.results[res.results.length - 1];
      if (last) {
        setLastOutcome({
          message: `Generated ${res.simulatedCount} simulated feed ${res.simulatedCount === 1 ? 'report' : 'reports'} (${res.alertsTriggered} alerts triggered).`,
          score: last.updatedHealth.score,
          status: last.updatedHealth.status,
          recommendation: last.updatedHealth.recommendation,
          engine: last.report.analysisEngine,
        });
      }
      await Promise.all([onRefresh(), loadRecentReports()]);
      onNotify(`Simulated ${res.simulatedCount} live feedback reports.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Simulation failed', 'error');
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Ingest & Simulate Feedback
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Submit single reports, import JSON/CSV batches, or trigger a simulated live community feed.
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Classifier:{' '}
          <span className="font-medium text-cyan-700 dark:text-cyan-400">
            {aiMode === 'gemini' ? 'Live Gemini Model' : 'Local Heuristic NLP'}
          </span>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800/70">
        {(
          [
            { id: 'manual', label: 'Manual Report', icon: Send },
            { id: 'bulk', label: 'Bulk JSON / CSV', icon: Upload },
            { id: 'simulate', label: 'Live Feed Simulator', icon: Play },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-slate-950 shadow-sm dark:bg-[#171f2c] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-7 dark:border-slate-800 dark:bg-[#10151d]">
          {/* Shared Product / Release Target */}
          {(tab !== 'simulate' || simTargetMode === 'selected') && (
            <div className="mb-5 grid grid-cols-1 gap-3 border-b border-slate-200 pb-4 sm:grid-cols-2 dark:border-slate-800">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Product</span>
                <select
                  value={productId}
                  onChange={(e) => setProductId(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.category})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Release Version</span>
                <select
                  value={releaseId}
                  onChange={(e) => setReleaseId(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 font-mono-data text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                >
                  {releases.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.version} ({r.healthScore}/100)
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {tab === 'manual' && (
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Source</span>
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  >
                    {ALL_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Platform</span>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  >
                    {ALL_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Reporter Handle</span>
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Report Title</span>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. App crashes when waking from sleep"
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Feedback Details</span>
                <textarea
                  required
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Describe the crash, FPS drop, memory leak, audio issue, or positive update experience..."
                  className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-cyan-600 px-5 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-60 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'Analyzing...' : 'Analyze & Submit Report'}
                </button>
              </div>
            </form>
          )}

          {tab === 'bulk' && (
            <form onSubmit={handleBulkImport} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800/70">
                  {(['json', 'csv'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => {
                        setBulkFormat(fmt);
                        setBulkPayload(fmt === 'json' ? SAMPLE_JSON : SAMPLE_CSV);
                      }}
                      className={`rounded px-3 py-1 text-xs font-medium uppercase ${
                        bulkFormat === fmt
                          ? 'bg-white text-slate-950 shadow-sm dark:bg-[#171f2c] dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setBulkPayload(bulkFormat === 'json' ? SAMPLE_JSON : SAMPLE_CSV)}
                  className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  Load sample template
                </button>
              </div>

              <textarea
                rows={9}
                value={bulkPayload}
                onChange={(e) => setBulkPayload(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono-data text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-slate-100"
              />

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Up to 25 reports per batch. CSV columns: title, content, platform, source, author.
                </span>
                <button
                  type="submit"
                  disabled={importing}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-cyan-600 px-5 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-cyan-500 dark:text-slate-950"
                >
                  <Upload className="h-4 w-4" />
                  {importing ? 'Importing...' : 'Import Batch'}
                </button>
              </div>
            </form>
          )}

          {tab === 'simulate' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Target Scope</span>
                  <select
                    value={simTargetMode}
                    onChange={(e) => setSimTargetMode(e.target.value as 'random' | 'selected')}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  >
                    <option value="selected">Selected product & build</option>
                    <option value="random">Random across ecosystem</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Scenario Profile</span>
                  <select
                    value={simBias}
                    onChange={(e) => setSimBias(e.target.value as 'mixed' | 'regression' | 'positive')}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  >
                    <option value="regression">Regression Spike</option>
                    <option value="mixed">Mixed Community Feed</option>
                    <option value="positive">Healthy / Positive Recovery</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Batch Count</span>
                  <select
                    value={simCount}
                    onChange={(e) => setSimCount(Number(e.target.value))}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 font-mono-data text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  >
                    <option value={1}>1 report</option>
                    <option value={3}>3 reports</option>
                    <option value={5}>5 reports</option>
                  </select>
                </label>
              </div>

              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Each simulated report runs through the real classification pipeline, merges into matching issue clusters, recalculates the release health score in SQLite, and raises alerts when thresholds are crossed.
              </p>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={simulating}
                  onClick={handleSimulate}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-cyan-600 px-5 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-60 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                >
                  <Play className="h-4 w-4" />
                  {simulating ? 'Generating...' : 'Run Simulation'}
                </button>
              </div>
            </div>
          )}

          {lastOutcome && (
            <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Latest Pipeline Result</div>
              <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">{lastOutcome.message}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <HealthStatusLabel
                  status={lastOutcome.status}
                  score={lastOutcome.score}
                  label={lastOutcome.recommendation}
                  compact
                />
                {lastOutcome.engine && (
                  <span className="text-slate-500 dark:text-slate-400">
                    Engine: {lastOutcome.engine}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Recently Analyzed Stream */}
        <div className="rounded-lg border border-slate-200 bg-white xl:col-span-5 dark:border-slate-800 dark:bg-[#10151d]">
          <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recently Analyzed Reports
            </h2>
          </div>
          <div className="max-h-[540px] divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
            {recentReports.map((rep) => (
              <div key={rep.id} className="px-5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {rep.title}
                  </span>
                  <span className={`text-xs capitalize shrink-0 ${severityTextClass(rep.severity)}`}>
                    {rep.issueCategory === 'none' ? rep.sentiment : rep.severity}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {rep.productName} {rep.version} · {rep.source} · {rep.platform} ·{' '}
                  {formatRelativeTime(rep.createdAt)}
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{rep.rootCauseSummary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
