import {
  Activity,
  Bell,
  GitCompare,
  LayoutDashboard,
  Package,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ViewId } from '../types.ts';

interface SidebarProps {
  activeView: ViewId;
  unreadAlerts: number;
  criticalCount: number;
  mobileOpen: boolean;
  onSelectView: (view: ViewId) => void;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: ViewId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'catalog', label: 'Catalog', icon: Package },
  { id: 'compare', label: 'Updates & Compare', icon: GitCompare },
  { id: 'issues', label: 'Issues', icon: ShieldAlert },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'ingest', label: 'Ingest / Simulate', icon: Activity },
];

export function Sidebar({
  activeView,
  unreadAlerts,
  criticalCount,
  mobileOpen,
  onSelectView,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white dark:border-slate-800/90 dark:bg-[#0d1118]">
      <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800/90">
        <button
          type="button"
          onClick={() => {
            onSelectView('overview');
            onCloseMobile();
          }}
          className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
        >
          TRACEN
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          const count =
            item.id === 'alerts' && unreadAlerts > 0
              ? unreadAlerts
              : item.id === 'issues' && criticalCount > 0
                ? criticalCount
                : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`flex min-h-[40px] w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-100 text-slate-950 dark:bg-slate-800/80 dark:text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/40 dark:hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 dark:text-slate-500'
                  }`}
                  strokeWidth={1.9}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {count !== null && (
                <span
                  className={`font-mono-data text-xs font-semibold ${
                    item.id === 'issues'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-cyan-600 dark:text-cyan-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-5 py-4 text-xs text-slate-500 dark:border-slate-800/90 dark:text-slate-400">
        <div className="font-medium text-slate-700 dark:text-slate-300">Update Intelligence</div>
        <div className="mt-0.5 text-slate-500 dark:text-slate-500">Apps · Games · Software & OS</div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[248px] shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
          />
          <div className="relative z-10 w-[260px] max-w-[82vw]">{navContent}</div>
        </div>
      )}
    </>
  );
}
