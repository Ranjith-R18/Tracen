import { AlertTriangle, CheckCircle2, OctagonAlert } from 'lucide-react';
import { healthTextClass } from '../lib/format.ts';
import type { HealthStatus } from '../types.ts';

interface HealthStatusLabelProps {
  status: HealthStatus;
  score?: number;
  label?: string;
  showScore?: boolean;
  compact?: boolean;
}

export function HealthStatusLabel({
  status,
  score,
  label,
  showScore = true,
  compact = false,
}: HealthStatusLabelProps) {
  const Icon =
    status === 'Safe' ? CheckCircle2 : status === 'Caution' ? AlertTriangle : OctagonAlert;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
        compact ? 'text-xs' : 'text-[13px]'
      } font-medium ${healthTextClass(status)}`}
    >
      <Icon className={compact ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} strokeWidth={1.9} />
      {showScore && typeof score === 'number' && (
        <span className="font-mono-data font-semibold">{score}</span>
      )}
      <span>{label ?? status}</span>
    </span>
  );
}
