import type { HealthStatus, IssueCategory, IssueStatus, Severity } from '../types.ts';

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs)) return iso;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function formatIssueCategory(cat: IssueCategory | string): string {
  switch (cat) {
    case 'crash':
      return 'Crash';
    case 'performance':
      return 'Performance';
    case 'ui_bug':
      return 'UI Bug';
    case 'security':
      return 'Security';
    case 'compatibility':
      return 'Compatibility';
    case 'audio_video':
      return 'Audio & Video';
    case 'network':
      return 'Network';
    case 'none':
      return 'None';
    default:
      return cat;
  }
}

export function healthTextClass(status: HealthStatus): string {
  switch (status) {
    case 'Safe':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'Caution':
      return 'text-amber-600 dark:text-amber-400';
    case 'Critical':
      return 'text-rose-600 dark:text-rose-400';
  }
}

export function healthBarClass(status: HealthStatus): string {
  switch (status) {
    case 'Safe':
      return 'bg-emerald-500';
    case 'Caution':
      return 'bg-amber-500';
    case 'Critical':
      return 'bg-rose-500';
  }
}

export function severityTextClass(severity: Severity): string {
  switch (severity) {
    case 'critical':
      return 'text-rose-600 dark:text-rose-400 font-semibold';
    case 'high':
      return 'text-amber-600 dark:text-amber-400 font-medium';
    case 'medium':
      return 'text-cyan-700 dark:text-cyan-400 font-medium';
    case 'low':
      return 'text-slate-600 dark:text-slate-400';
  }
}

export function statusTextClass(status: IssueStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'text-rose-600 dark:text-rose-400';
    case 'Investigating':
      return 'text-amber-600 dark:text-amber-400';
    case 'Mitigated':
      return 'text-cyan-700 dark:text-cyan-400';
    case 'Resolved':
      return 'text-emerald-600 dark:text-emerald-400';
  }
}
