import type { HealthStatus, IssueCategory, Sentiment, Severity } from '../types.ts';

export interface ScoreReportInput {
  sentiment: Sentiment;
  severity: Severity;
  issueCategory: IssueCategory;
}

export interface HealthScoreResult {
  score: number;
  status: HealthStatus;
  recommendation: string;
  severityPenalty: number;
  negativeRatio: number;
  criticalCount: number;
  highCount: number;
}

const SEVERITY_WEIGHTS: Record<Severity, number> = {
  low: 2,
  medium: 6,
  high: 14,
  critical: 26,
};

/**
 * Computes a deterministic Update Health Score (0-100) from classified feedback reports.
 * Higher scores represent safer, more stable releases.
 */
export function calculateHealthScore(reports: ScoreReportInput[]): HealthScoreResult {
  if (reports.length === 0) {
    return {
      score: 94,
      status: 'Safe',
      recommendation: 'Safe to Update',
      severityPenalty: 0,
      negativeRatio: 0,
      criticalCount: 0,
      highCount: 0,
    };
  }

  let positive = 0;
  let negative = 0;
  let criticalCount = 0;
  let highCount = 0;
  let weightedIssueLoad = 0;

  for (const r of reports) {
    if (r.sentiment === 'positive') positive += 1;
    if (r.sentiment === 'negative') negative += 1;

    if (r.issueCategory !== 'none' || r.sentiment === 'negative') {
      const weight = SEVERITY_WEIGHTS[r.severity] ?? 4;
      const categoryMultiplier =
        r.issueCategory === 'security' || r.issueCategory === 'crash' ? 1.25 : 1.0;
      weightedIssueLoad += weight * categoryMultiplier;
    }

    if (r.severity === 'critical' && (r.sentiment === 'negative' || r.issueCategory !== 'none')) {
      criticalCount += 1;
    } else if (r.severity === 'high' && (r.sentiment === 'negative' || r.issueCategory !== 'none')) {
      highCount += 1;
    }
  }

  const total = reports.length;
  const negativeRatio = negative / total;
  const positiveRatio = positive / total;

  // Normalize average severity per report with volume dampening so a single isolated report
  // doesn't swing an otherwise healthy release to 0, while repeated critical clusters tank it quickly.
  const avgLoad = weightedIssueLoad / total;
  const volumeAmplifier = Math.min(1.65, 0.72 + Math.log10(total + 1) * 0.85);
  const severityPenalty = avgLoad * volumeAmplifier * 1.45;
  const sentimentPenalty = negativeRatio * 28 - positiveRatio * 10;
  const criticalClusterPenalty = criticalCount >= 2 ? 12 + (criticalCount - 2) * 4 : criticalCount * 5;

  const rawScore = 98 - severityPenalty - sentimentPenalty - criticalClusterPenalty;
  const score = Math.max(8, Math.min(100, Math.round(rawScore)));

  let status: HealthStatus;
  let recommendation: string;

  if (score >= 76 && criticalCount < 2) {
    status = 'Safe';
    recommendation = 'Safe to Update';
  } else if (score >= 48) {
    status = 'Caution';
    recommendation = 'Hold / Caution';
  } else {
    status = 'Critical';
    recommendation = 'Critical — Rollback Advised';
  }

  return {
    score,
    status,
    recommendation,
    severityPenalty: Math.round(severityPenalty * 10) / 10,
    negativeRatio: Math.round(negativeRatio * 100) / 100,
    criticalCount,
    highCount,
  };
}

export function deriveStatusFromScore(score: number): { status: HealthStatus; recommendation: string } {
  if (score >= 76) return { status: 'Safe', recommendation: 'Safe to Update' };
  if (score >= 48) return { status: 'Caution', recommendation: 'Hold / Caution' };
  return { status: 'Critical', recommendation: 'Critical — Rollback Advised' };
}
