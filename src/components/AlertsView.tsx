import { AlertTriangle, CheckCheck, Info, OctagonAlert } from 'lucide-react';
import { useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import { formatRelativeTime } from '../lib/format.ts';
import type { AlertItem, AlertSeverity } from '../types.ts';

interface AlertsViewProps {
  alerts: AlertItem[];
  onRefresh: () => Promise<void>;
  onJumpProduct: (productId: number) => void;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export function AlertsView({ alerts, onRefresh, onJumpProduct, onNotify }: AlertsViewProps) {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [severity, setSeverity] = useState<AlertSeverity | 'All'>('All');

  const filtered = alerts.filter((a) => {
    if (unreadOnly && a.isRead) return false;
    if (severity !== 'All' && a.severity !== severity) return false;
    return true;
  });

  const unreadCount = alerts.filter((a) => !a.isRead).length;

  async function toggleRead(alert: AlertItem) {
    try {
      await apiRequest(`/api/alerts/${alert.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isRead: !alert.isRead }),
      });
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update alert', 'error');
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/api/alerts/read-all', { method: 'POST' });
      await onRefresh();
      onNotify('All alerts marked as read.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to mark alerts read', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Alert Center
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Regression alerts and stability changes triggered across watchlisted and high-severity updates.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-[#10151d] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read ({unreadCount})
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10151d]">
        <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800/70">
          {(['All', 'critical', 'warning', 'info'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverity(sev)}
              className={`rounded px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                severity === sev
                  ? 'bg-white text-slate-950 shadow-sm dark:bg-[#171f2c] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {sev === 'All' ? 'All Severities' : sev}
            </button>
          ))}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
            className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
          />
          Unread only
        </label>
      </div>

      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#10151d]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No alerts match this view.
          </div>
        ) : (
          filtered.map((alert) => {
            const Icon =
              alert.severity === 'critical'
                ? OctagonAlert
                : alert.severity === 'warning'
                  ? AlertTriangle
                  : Info;
            const iconClass =
              alert.severity === 'critical'
                ? 'text-rose-600 dark:text-rose-400'
                : alert.severity === 'warning'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-cyan-600 dark:text-cyan-400';

            return (
              <div
                key={alert.id}
                className={`flex flex-col gap-3 px-5 py-4 transition-colors sm:flex-row sm:items-start sm:justify-between ${
                  !alert.isRead ? 'bg-slate-50/70 dark:bg-slate-800/20' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} />
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-semibold capitalize ${iconClass}`}>{alert.severity}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">{alert.productName}</span>
                      <span className="font-mono-data">{alert.version}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(alert.createdAt)}</span>
                      {!alert.isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-cyan-600 dark:text-cyan-400">Unread</span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {alert.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {alert.message}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3 pl-7 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onJumpProduct(alert.productId)}
                    className="text-xs font-medium text-cyan-700 hover:underline whitespace-nowrap dark:text-cyan-400"
                  >
                    Inspect product
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleRead(alert)}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap dark:text-slate-400 dark:hover:text-white"
                  >
                    {alert.isRead ? 'Mark unread' : 'Mark read'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
