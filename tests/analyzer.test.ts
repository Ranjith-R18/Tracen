import { describe, expect, it } from 'vitest';
import {
  analyzeFeedbackHeuristic,
  buildClusterSignature,
} from '../server/lib/ai-analyzer.ts';
import { calculateHealthScore } from '../server/lib/health-score.ts';

describe('calculateHealthScore', () => {
  it('returns healthy baseline when no reports exist', () => {
    const res = calculateHealthScore([]);
    expect(res.score).toBeGreaterThanOrEqual(90);
    expect(res.status).toBe('Safe');
    expect(res.recommendation).toBe('Safe to Update');
  });

  it('scores overwhelmingly positive feedback as Safe', () => {
    const res = calculateHealthScore([
      { sentiment: 'positive', severity: 'low', issueCategory: 'none' },
      { sentiment: 'positive', severity: 'low', issueCategory: 'none' },
      { sentiment: 'positive', severity: 'low', issueCategory: 'none' },
      { sentiment: 'neutral', severity: 'low', issueCategory: 'none' },
    ]);
    expect(res.score).toBeGreaterThanOrEqual(85);
    expect(res.status).toBe('Safe');
  });

  it('drops to Critical when multiple critical crash reports accumulate', () => {
    const res = calculateHealthScore([
      { sentiment: 'negative', severity: 'critical', issueCategory: 'crash' },
      { sentiment: 'negative', severity: 'critical', issueCategory: 'crash' },
      { sentiment: 'negative', severity: 'high', issueCategory: 'performance' },
      { sentiment: 'negative', severity: 'critical', issueCategory: 'crash' },
    ]);
    expect(res.score).toBeLessThan(48);
    expect(res.status).toBe('Critical');
    expect(res.recommendation).toBe('Critical — Rollback Advised');
  });
});

describe('analyzeFeedbackHeuristic', () => {
  it('detects critical crash regressions accurately', () => {
    const result = analyzeFeedbackHeuristic(
      'BSOD after waking from sleep',
      'Four laptops hit a blue screen kernel panic immediately after installing the update. Recommend rollback immediately.',
    );
    expect(result.sentiment).toBe('negative');
    expect(result.issueCategory).toBe('crash');
    expect(result.severity).toBe('critical');
    expect(result.analysisEngine).toBe('heuristic');
  });

  it('detects performance degradation and shader stutter', () => {
    const result = analyzeFeedbackHeuristic(
      'DirectX 12 shader stutter',
      'Seeing severe FPS drop and microstutter on RTX 4080 after patch.',
    );
    expect(result.sentiment).toBe('negative');
    expect(result.issueCategory).toBe('performance');
    expect(['medium', 'high', 'critical']).toContain(result.severity);
  });

  it('recognizes positive feedback with no active issue', () => {
    const result = analyzeFeedbackHeuristic(
      'Smooth update on macOS',
      'Zero crashes, faster launch, and battery is better after installing this release.',
    );
    expect(result.sentiment).toBe('positive');
    expect(result.issueCategory).toBe('none');
  });
});

describe('buildClusterSignature', () => {
  it('clusters similar reports into identical signature keys', () => {
    const a = buildClusterSignature(1, 2, 'performance', 'DX12 shader stutter on 4080', 'Pipeline stutter');
    const b = buildClusterSignature(1, 2, 'performance', 'Constant shader stutter after update', 'DirectX 12 lag');
    expect(a).toBe(b);
  });
});
