import { Menu, Moon, Plus, Sun } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AlertsView } from './components/AlertsView.tsx';
import { CatalogView } from './components/CatalogView.tsx';
import { IngestView } from './components/IngestView.tsx';
import { IssuesView } from './components/IssuesView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { ToastStack } from './components/Toast.tsx';
import { UpdatesCompareView } from './components/UpdatesCompareView.tsx';
import { apiRequest } from './lib/api.ts';
import type {
  AlertItem,
  DetectedIssue,
  OverviewData,
  Product,
  ProductCategory,
  ToastMessage,
  ViewId,
} from './types.ts';

const VALID_VIEWS: ViewId[] = ['overview', 'catalog', 'compare', 'issues', 'alerts', 'ingest'];

const VIEW_LABELS: Record<ViewId, string> = {
  overview: 'Overview',
  catalog: 'Catalog',
  compare: 'Updates & Compare',
  issues: 'Issues',
  alerts: 'Alerts',
  ingest: 'Ingest / Simulate',
};

function readInitialQuery(): {
  view: ViewId;
  category: ProductCategory | 'All';
  productId: number | null;
} {
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view') as ViewId | null;
  const rawCat = params.get('category');
  const rawProd = params.get('product');

  const view = rawView && VALID_VIEWS.includes(rawView) ? rawView : 'overview';
  const category =
    rawCat === 'App' || rawCat === 'Game' || rawCat === 'Software' ? rawCat : 'All';
  const parsedProd = rawProd ? Number(rawProd) : NaN;
  const productId = Number.isInteger(parsedProd) && parsedProd > 0 ? parsedProd : null;

  return { view, category, productId };
}

export default function App() {
  const initial = readInitialQuery();
  const [activeView, setActiveView] = useState<ViewId>(initial.view);
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | 'All'>(initial.category);
  const [focusedProductId, setFocusedProductId] = useState<number | null>(initial.productId);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('tracen_theme');
    return saved ? saved === 'dark' : true;
  });

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [issues, setIssues] = useState<DetectedIssue[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Apply dark mode class cleanly on root element
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('tracen_theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  // Sync active navigation & category filter into URL query params
  useEffect(() => {
    const params = new URLSearchParams();
    params.set('view', activeView);
    if (categoryFilter !== 'All' && activeView === 'catalog') {
      params.set('category', categoryFilter);
    }
    if (focusedProductId && ['catalog', 'compare', 'issues', 'ingest'].includes(activeView)) {
      params.set('product', String(focusedProductId));
    }
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  }, [activeView, categoryFilter, focusedProductId]);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [ovRes, prodRes, issRes, alertRes] = await Promise.all([
        apiRequest<OverviewData>('/api/overview'),
        apiRequest<{ products: Product[] }>('/api/products'),
        apiRequest<{ issues: DetectedIssue[] }>('/api/issues'),
        apiRequest<{ alerts: AlertItem[] }>('/api/alerts'),
      ]);
      setOverview(ovRes);
      setProducts(prodRes.products);
      setIssues(issRes.issues);
      setAlerts(alertRes.alerts);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load TRACEN data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  function handleNavigate(
    view: ViewId,
    options?: { category?: ProductCategory | 'All'; productId?: number },
  ) {
    setActiveView(view);
    if (options?.category !== undefined) {
      setCategoryFilter(options.category);
    }
    setFocusedProductId(options?.productId ?? null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const unreadAlerts = alerts.filter((a) => !a.isRead).length;
  const criticalIssuesCount = issues.filter(
    (i) => i.severity === 'critical' && i.status !== 'Resolved',
  ).length;

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 dark:bg-[#090c11] dark:text-[#e6ebf2]">
      <div className="flex min-h-screen">
        <Sidebar
          activeView={activeView}
          unreadAlerts={unreadAlerts}
          criticalCount={criticalIssuesCount}
          mobileOpen={mobileMenuOpen}
          onSelectView={(v) => handleNavigate(v)}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Compact 56px Top Bar */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8 dark:border-slate-800/90 dark:bg-[#0d1118]/95">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <span className="font-display font-semibold text-slate-900 lg:hidden dark:text-white">
                  TRACEN
                </span>
                <span className="hidden text-slate-400 sm:inline lg:hidden">/</span>
                <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                  {VIEW_LABELS[activeView]}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setIsDark((d) => !d)}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/90 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('ingest')}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-cyan-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-cyan-700 whitespace-nowrap shrink-0 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Submit Report
              </button>
            </div>
          </header>

          {/* Main Workspace */}
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {error && (
              <div className="mb-6 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200">
                {error}
              </div>
            )}

            {loading || !overview ? (
              <div className="space-y-6">
                <div className="h-8 w-56 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800/70" />
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10151d]"
                    />
                  ))}
                </div>
                <div className="h-72 animate-pulse rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#10151d]" />
              </div>
            ) : (
              <>
                {activeView === 'overview' && (
                  <OverviewView data={overview} isDark={isDark} onNavigate={handleNavigate} />
                )}

                {activeView === 'catalog' && (
                  <CatalogView
                    products={products}
                    initialCategory={categoryFilter}
                    initialProductId={focusedProductId}
                    onCategoryChange={(cat) => setCategoryFilter(cat)}
                    onRefresh={refreshAll}
                    onJumpCompare={(id) => handleNavigate('compare', { productId: id })}
                    onJumpIngest={(id) => handleNavigate('ingest', { productId: id })}
                    onNotify={notify}
                  />
                )}

                {activeView === 'compare' && (
                  <UpdatesCompareView
                    products={products}
                    initialProductId={focusedProductId}
                    onRefresh={refreshAll}
                    onNotify={notify}
                  />
                )}

                {activeView === 'issues' && (
                  <IssuesView
                    issues={issues}
                    products={products}
                    initialProductId={focusedProductId}
                    onRefresh={refreshAll}
                    onNotify={notify}
                  />
                )}

                {activeView === 'alerts' && (
                  <AlertsView
                    alerts={alerts}
                    onRefresh={refreshAll}
                    onJumpProduct={(id) => handleNavigate('catalog', { productId: id })}
                    onNotify={notify}
                  />
                )}

                {activeView === 'ingest' && (
                  <IngestView
                    products={products}
                    aiMode={overview.aiMode}
                    initialProductId={focusedProductId}
                    onRefresh={refreshAll}
                    onNotify={notify}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
