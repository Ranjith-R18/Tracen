import {
  ArrowRight,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import {
  formatIssueCategory,
  formatRelativeTime,
  formatShortDate,
  healthBarClass,
  severityTextClass,
  statusTextClass,
} from '../lib/format.ts';
import {
  ALL_PLATFORMS,
  ALL_RELEASE_TAGS,
  type HealthStatus,
  type Product,
  type ProductCategory,
  type ProductDetailResponse,
} from '../types.ts';
import { HealthStatusLabel } from './HealthBadge.tsx';

interface CatalogViewProps {
  products: Product[];
  initialCategory?: ProductCategory | 'All';
  initialProductId?: number | null;
  onCategoryChange: (cat: ProductCategory | 'All') => void;
  onRefresh: () => Promise<void>;
  onJumpCompare: (productId: number) => void;
  onJumpIngest: (productId: number) => void;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export function CatalogView({
  products,
  initialCategory = 'All',
  initialProductId = null,
  onCategoryChange,
  onRefresh,
  onJumpCompare,
  onJumpIngest,
  onNotify,
}: CatalogViewProps) {
  const [category, setCategory] = useState<ProductCategory | 'All'>(initialCategory);
  const [platform, setPlatform] = useState<string>('All');
  const [status, setStatus] = useState<HealthStatus | 'All'>('All');
  const [watchOnly, setWatchOnly] = useState(false);
  const [search, setSearch] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(initialProductId);
  const [detail, setDetail] = useState<ProductDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Add Product form state
  const [formName, setFormName] = useState('');
  const [formVendor, setFormVendor] = useState('');
  const [formCat, setFormCat] = useState<ProductCategory>('App');
  const [formPlatforms, setFormPlatforms] = useState<string[]>(['Windows', 'macOS']);
  const [formVersion, setFormVersion] = useState('1.0.0');
  const [formDesc, setFormDesc] = useState('');
  const [formChangelog, setFormChangelog] = useState('Initial tracked release baseline.');
  const [formWatch, setFormWatch] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    if (initialProductId) {
      setSelectedId(initialProductId);
    }
  }, [initialProductId]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    apiRequest<ProductDetailResponse>(`/api/products/${selectedId}`)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, products]);

  const filtered = products.filter((p) => {
    if (category !== 'All' && p.category !== category) return false;
    if (platform !== 'All' && !p.platforms.includes(platform)) return false;
    if (status !== 'All' && p.healthStatus !== status) return false;
    if (watchOnly && !p.watchlisted) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.vendor.toLowerCase().includes(q) ||
        p.latestVersion.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function toggleWatchlist(product: Product) {
    try {
      await apiRequest(`/api/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ watchlisted: !product.watchlisted }),
      });
      await onRefresh();
      onNotify(
        !product.watchlisted
          ? `${product.name} added to watchlist alerts.`
          : `${product.name} removed from watchlist.`,
        'info',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update watchlist', 'error');
    }
  }

  async function handleDeleteProduct(product: Product) {
    try {
      await apiRequest(`/api/products/${product.id}`, { method: 'DELETE' });
      setSelectedId(null);
      await onRefresh();
      onNotify(`Stopped tracking ${product.name}.`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove product', 'error');
    }
  }

  function toggleFormPlatform(plat: string) {
    setFormPlatforms((prev) =>
      prev.includes(plat) ? prev.filter((x) => x !== plat) : [...prev, plat],
    );
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!formName.trim() || !formVendor.trim() || formPlatforms.length === 0) {
      onNotify('Enter name, vendor, and select at least one platform.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ product: Product }>('/api/products', {
        method: 'POST',
        body: JSON.stringify({
          name: formName.trim(),
          vendor: formVendor.trim(),
          category: formCat,
          platforms: formPlatforms,
          description: formDesc.trim(),
          watchlisted: formWatch,
          initialVersion: formVersion.trim() || '1.0.0',
          initialChangelog: formChangelog.trim() || 'Initial tracked release baseline.',
          initialTags: [ALL_RELEASE_TAGS[1]],
        }),
      });
      setShowAddModal(false);
      setFormName('');
      setFormVendor('');
      setFormDesc('');
      setFormVersion('1.0.0');
      setFormChangelog('Initial tracked release baseline.');
      await onRefresh();
      setSelectedId(res.product.id);
      onNotify(`Now tracking ${res.product.name} (${res.product.latestVersion}).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add product', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Software Catalog & Watchlist
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Filter tracked apps, games, and desktop software by platform, category, and stability status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-cyan-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-cyan-700 whitespace-nowrap shrink-0 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
        >
          <Plus className="h-4 w-4" />
          Add Product
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10151d]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800/70">
            {(['All', 'App', 'Game', 'Software'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  onCategoryChange(cat);
                }}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-[#171f2c] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {cat === 'All' ? 'All Categories' : cat === 'Software' ? 'Software & OS' : `${cat}s`}
              </button>
            ))}
          </div>

          <div className="relative flex-1 lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products, vendors, versions..."
              className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <select
            aria-label="Filter by platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-slate-200"
          >
            <option value="All">All Platforms</option>
            {ALL_PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by health status"
            value={status}
            onChange={(e) => setStatus(e.target.value as HealthStatus | 'All')}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-slate-200"
          >
            <option value="All">All Health Statuses</option>
            <option value="Safe">Safe to Update</option>
            <option value="Caution">Hold / Caution</option>
            <option value="Critical">Critical</option>
          </select>

          <button
            type="button"
            onClick={() => setWatchOnly((w) => !w)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              watchOnly
                ? 'border-amber-500/60 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0d1118] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${watchOnly ? 'fill-amber-500 text-amber-500' : ''}`} />
            Watchlisted Only
          </button>

          <span className="ml-auto font-mono-data text-xs text-slate-500 dark:text-slate-400">
            {filtered.length} of {products.length} products
          </span>
        </div>
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-[#10151d]">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No products match your current filters.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Clear your search or filters, or add a new app, game, or software to track.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('All');
              onCategoryChange('All');
              setPlatform('All');
              setStatus('All');
              setWatchOnly(false);
              setSearch('');
            }}
            className="mt-4 rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((product) => (
            <article
              key={product.id}
              className="flex h-full flex-col rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#10151d] dark:hover:border-slate-700"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {product.category === 'Software' ? 'Software & OS' : product.category} · {product.vendor}
                  </div>
                  <h2 className="mt-1 truncate font-display text-base font-semibold text-slate-900 dark:text-white">
                    {product.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => toggleWatchlist(product)}
                  aria-label={product.watchlisted ? `Remove ${product.name} from watchlist` : `Watch ${product.name}`}
                  className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800"
                >
                  <Star
                    className={`h-4 w-4 ${
                      product.watchlisted ? 'fill-amber-500 text-amber-500' : ''
                    }`}
                  />
                </button>
              </div>

              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {product.description || 'Tracked software release monitor.'}
              </p>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-xs font-medium text-slate-700 dark:text-slate-300">
                    v{product.latestVersion.replace(/^v/i, '')}
                  </span>
                  <HealthStatusLabel
                    status={product.healthStatus}
                    score={product.healthScore}
                    compact
                  />
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-sm ${healthBarClass(product.healthStatus)}`}
                    style={{ width: `${product.healthScore}%` }}
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate">{product.platforms.join(', ')}</span>
                  <span className="font-mono-data shrink-0 ml-2">
                    {product.openIssuesCount} open · {product.reportCount} reports
                  </span>
                </div>
              </div>

              <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedId(product.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  Inspect details
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onJumpCompare(product.id)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  Compare versions
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Product Detail Slide-Over Drawer */}
      {selectedId !== null && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close product details"
            onClick={() => setSelectedId(null)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
          />
          <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0d1118]">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {detail?.product.category ?? 'Product'} · {detail?.product.vendor ?? ''}
                </div>
                <h2 className="truncate font-display text-lg font-bold text-slate-900 dark:text-white">
                  {detail?.product.name ?? 'Loading...'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close drawer"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {detailLoading || !detail ? (
                <div className="space-y-4">
                  <div className="h-16 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800/60" />
                  <div className="h-28 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800/60" />
                  <div className="h-28 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800/60" />
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Latest Release: <span className="font-mono-data text-slate-800 dark:text-slate-200">{detail.product.latestVersion}</span>
                      </div>
                      <div className="mt-1.5">
                        <HealthStatusLabel
                          status={detail.product.healthStatus}
                          score={detail.product.healthScore}
                          label={detail.product.recommendation}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onJumpIngest(detail.product.id)}
                        className="rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-700 dark:bg-cyan-500 dark:text-slate-950"
                      >
                        Submit Report
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(detail.product)}
                        aria-label={`Remove ${detail.product.name}`}
                        className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:hover:border-rose-800 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        Release History ({detail.releases.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => onJumpCompare(detail.product.id)}
                        className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400"
                      >
                        Compare versions
                      </button>
                    </div>
                    <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                      {detail.releases.map((rel) => (
                        <div key={rel.id} className="py-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-data text-sm font-semibold text-slate-900 dark:text-white">
                              {rel.version}
                            </span>
                            <HealthStatusLabel status={rel.healthStatus} score={rel.healthScore} compact />
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {formatShortDate(rel.releaseDate)} · {rel.tags.join(', ')} · {rel.reportCount} reports
                          </div>
                          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                            {rel.changelogSummary}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Detected Issues ({detail.issues.length})
                    </h3>
                    {detail.issues.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        No active or historical issue clusters detected yet.
                      </p>
                    ) : (
                      <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                        {detail.issues.map((iss) => (
                          <div key={iss.id} className="py-3">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {iss.title}
                              </span>
                              <span className={`text-xs capitalize shrink-0 ${severityTextClass(iss.severity)}`}>
                                {iss.severity}
                              </span>
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              <span className={statusTextClass(iss.status)}>{iss.status}</span> ·{' '}
                              {formatIssueCategory(iss.category)} · {iss.reportCount} reports · {iss.version}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Recent Reports ({detail.reports.length})
                    </h3>
                    <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                      {detail.reports.slice(0, 8).map((rep) => (
                        <div key={rep.id} className="py-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-800 dark:text-slate-200">{rep.title}</span>
                            <span className="text-slate-500 shrink-0 dark:text-slate-400">
                              {formatRelativeTime(rep.createdAt)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {rep.source} · {rep.platform} · <span className="capitalize">{rep.sentiment}</span> · {rep.analysisEngine}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{rep.content}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close modal"
            onClick={() => setShowAddModal(false)}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px]"
          />
          <form
            onSubmit={handleCreateProduct}
            className="relative z-10 w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#10151d]"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Track New Product
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Product Name</span>
                  <input
                    required
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Adobe Premiere Pro"
                    className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Vendor / Studio</span>
                  <input
                    required
                    type="text"
                    value={formVendor}
                    onChange={(e) => setFormVendor(e.target.value)}
                    placeholder="e.g. Adobe"
                    className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Category</span>
                  <select
                    value={formCat}
                    onChange={(e) => setFormCat(e.target.value as ProductCategory)}
                    className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  >
                    <option value="App">App (Mobile & Web)</option>
                    <option value="Game">Game (PC & Console)</option>
                    <option value="Software">Software & OS</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Initial Version</span>
                  <input
                    required
                    type="text"
                    value={formVersion}
                    onChange={(e) => setFormVersion(e.target.value)}
                    placeholder="e.g. 25.1.0"
                    className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 font-mono-data text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                  />
                </label>
              </div>

              <div>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Platforms</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ALL_PLATFORMS.map((plat) => {
                    const selected = formPlatforms.includes(plat);
                    return (
                      <button
                        key={plat}
                        type="button"
                        onClick={() => toggleFormPlatform(plat)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-cyan-600 bg-cyan-50 text-cyan-800 dark:border-cyan-500 dark:bg-cyan-500/15 dark:text-cyan-300'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        {plat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Description</span>
                <input
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Short summary of what this product covers"
                  className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Initial Changelog Summary</span>
                <input
                  type="text"
                  value={formChangelog}
                  onChange={(e) => setFormChangelog(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-[#0d1118] dark:text-white"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={formWatch}
                  onChange={(e) => setFormWatch(e.target.checked)}
                  className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                />
                Subscribe to watchlist regression alerts
              </label>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-cyan-600 px-4 py-2 text-xs font-medium text-white hover:bg-cyan-700 disabled:opacity-60 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
              >
                {submitting ? 'Saving...' : 'Start Tracking'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
