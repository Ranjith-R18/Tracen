import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildClusterSignature } from './lib/ai-analyzer.ts';
import { calculateHealthScore } from './lib/health-score.ts';
import type { AnalysisResult, IssueCategory, Sentiment, Severity } from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'tracen.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  dbInstance = db;
  return db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      vendor TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('App', 'Game', 'Software')),
      platforms TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon_key TEXT NOT NULL DEFAULT 'box',
      watchlisted INTEGER NOT NULL DEFAULT 0,
      latest_version TEXT NOT NULL DEFAULT '1.0.0',
      health_score INTEGER NOT NULL DEFAULT 94,
      health_status TEXT NOT NULL DEFAULT 'Safe' CHECK(health_status IN ('Safe', 'Caution', 'Critical')),
      recommendation TEXT NOT NULL DEFAULT 'Safe to Update',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS releases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      version TEXT NOT NULL,
      release_date TEXT NOT NULL,
      changelog_summary TEXT NOT NULL,
      changelog_notes TEXT NOT NULL,
      tags TEXT NOT NULL,
      health_score INTEGER NOT NULL DEFAULT 94,
      health_status TEXT NOT NULL DEFAULT 'Safe' CHECK(health_status IN ('Safe', 'Caution', 'Critical')),
      recommendation TEXT NOT NULL DEFAULT 'Safe to Update',
      report_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(product_id, version),
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS detected_issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      release_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('low', 'medium', 'high', 'critical')),
      status TEXT NOT NULL DEFAULT 'Investigating' CHECK(status IN ('Investigating', 'Confirmed', 'Mitigated', 'Resolved')),
      report_count INTEGER NOT NULL DEFAULT 1,
      affected_platforms TEXT NOT NULL,
      summary TEXT NOT NULL,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      trend TEXT NOT NULL DEFAULT 'rising' CHECK(trend IN ('rising', 'stable', 'declining')),
      signature_key TEXT NOT NULL,
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY(release_id) REFERENCES releases(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS feedback_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      release_id INTEGER NOT NULL,
      source TEXT NOT NULL,
      platform TEXT NOT NULL,
      author TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      sentiment TEXT NOT NULL CHECK(sentiment IN ('positive', 'neutral', 'negative')),
      issue_category TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('low', 'medium', 'high', 'critical')),
      root_cause_summary TEXT NOT NULL,
      analysis_engine TEXT NOT NULL CHECK(analysis_engine IN ('gemini', 'heuristic')),
      cluster_id INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY(release_id) REFERENCES releases(id) ON DELETE CASCADE,
      FOREIGN KEY(cluster_id) REFERENCES detected_issues(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      release_id INTEGER NOT NULL,
      issue_id INTEGER,
      severity TEXT NOT NULL CHECK(severity IN ('info', 'warning', 'critical')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY(release_id) REFERENCES releases(id) ON DELETE CASCADE,
      FOREIGN KEY(issue_id) REFERENCES detected_issues(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_releases_product ON releases(product_id);
    CREATE INDEX IF NOT EXISTS idx_reports_release ON feedback_reports(release_id);
    CREATE INDEX IF NOT EXISTS idx_reports_product ON feedback_reports(product_id);
    CREATE INDEX IF NOT EXISTS idx_reports_created ON feedback_reports(created_at);
    CREATE INDEX IF NOT EXISTS idx_issues_release ON detected_issues(release_id);
    CREATE INDEX IF NOT EXISTS idx_issues_product ON detected_issues(product_id);
    CREATE INDEX IF NOT EXISTS idx_issues_signature ON detected_issues(signature_key);
    CREATE INDEX IF NOT EXISTS idx_alerts_read ON alerts(is_read, created_at);
  `);
}

export function safeJsonParse<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `product-${Date.now()}`;
}

/**
 * Recomputes health score and status for a specific release and propagates latest health to its product.
 */
export function recalculateReleaseAndProductHealth(db: DatabaseSync, releaseId: number): {
  score: number;
  status: string;
  recommendation: string;
  productId: number;
} {
  const relRow = db
    .prepare('SELECT id, product_id, version FROM releases WHERE id = ?')
    .get(releaseId) as { id: number; product_id: number; version: string } | undefined;

  if (!relRow) {
    throw new Error(`Release ${releaseId} not found`);
  }

  const reportRows = db
    .prepare('SELECT sentiment, severity, issue_category FROM feedback_reports WHERE release_id = ?')
    .all(releaseId) as Array<{ sentiment: Sentiment; severity: Severity; issue_category: IssueCategory }>;

  const computed = calculateHealthScore(
    reportRows.map((r) => ({
      sentiment: r.sentiment,
      severity: r.severity,
      issueCategory: r.issue_category,
    })),
  );

  db.prepare(
    `UPDATE releases
     SET health_score = ?, health_status = ?, recommendation = ?, report_count = ?
     WHERE id = ?`,
  ).run(computed.score, computed.status, computed.recommendation, reportRows.length, releaseId);

  const latestRelease = db
    .prepare(
      `SELECT version, health_score, health_status, recommendation
       FROM releases
       WHERE product_id = ?
       ORDER BY release_date DESC, id DESC
       LIMIT 1`,
    )
    .get(relRow.product_id) as
    | { version: string; health_score: number; health_status: string; recommendation: string }
    | undefined;

  if (latestRelease) {
    db.prepare(
      `UPDATE products
       SET latest_version = ?, health_score = ?, health_status = ?, recommendation = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      latestRelease.version,
      latestRelease.health_score,
      latestRelease.health_status,
      latestRelease.recommendation,
      new Date().toISOString(),
      relRow.product_id,
    );
  }

  return {
    score: computed.score,
    status: computed.status,
    recommendation: computed.recommendation,
    productId: relRow.product_id,
  };
}

const SEVERITY_RANK: Record<Severity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

/**
 * Persists an analyzed feedback report, automatically merges or opens an issue cluster,
 * recalculates release/product health, and raises an alert when a regression warrants attention.
 */
export function ingestAnalyzedReport(
  db: DatabaseSync,
  input: {
    productId: number;
    releaseId: number;
    source: string;
    platform: string;
    author: string;
    title: string;
    content: string;
    createdAt?: string;
  },
  analysis: AnalysisResult,
): {
  reportId: number;
  clusterId: number | null;
  alertCreated: boolean;
  updatedHealth: { score: number; status: string; recommendation: string };
} {
  const createdAt = input.createdAt ?? new Date().toISOString();
  const prevRelease = db
    .prepare('SELECT version, health_score, health_status FROM releases WHERE id = ?')
    .get(input.releaseId) as { version: string; health_score: number; health_status: string } | undefined;

  const product = db
    .prepare('SELECT name, watchlisted FROM products WHERE id = ?')
    .get(input.productId) as { name: string; watchlisted: number } | undefined;

  let clusterId: number | null = null;
  let alertCreated = false;

  if (analysis.issueCategory !== 'none' && analysis.sentiment !== 'positive') {
    const signatureKey = buildClusterSignature(
      input.productId,
      input.releaseId,
      analysis.issueCategory,
      input.title,
      input.content,
    );

    const existingCluster = db
      .prepare('SELECT id, severity, report_count, affected_platforms, status FROM detected_issues WHERE signature_key = ?')
      .get(signatureKey) as
      | { id: number; severity: Severity; report_count: number; affected_platforms: string; status: string }
      | undefined;

    if (existingCluster) {
      const platforms = safeJsonParse<string[]>(existingCluster.affected_platforms, []);
      if (!platforms.includes(input.platform)) {
        platforms.push(input.platform);
      }
      const nextSeverity =
        SEVERITY_RANK[analysis.severity] > SEVERITY_RANK[existingCluster.severity]
          ? analysis.severity
          : existingCluster.severity;
      const nextCount = existingCluster.report_count + 1;
      const nextTrend = nextCount >= 3 ? 'rising' : 'stable';
      const nextStatus = existingCluster.status === 'Resolved' ? 'Investigating' : existingCluster.status;

      db.prepare(
        `UPDATE detected_issues
         SET report_count = ?, affected_platforms = ?, severity = ?, last_seen_at = ?, trend = ?, status = ?
         WHERE id = ?`,
      ).run(nextCount, JSON.stringify(platforms), nextSeverity, createdAt, nextTrend, nextStatus, existingCluster.id);
      clusterId = existingCluster.id;
    } else {
      const clusterTitle =
        analysis.suggestedClusterTitle?.trim() || input.title.trim().slice(0, 72) || 'Post-update regression';
      const insertedCluster = db
        .prepare(
          `INSERT INTO detected_issues
           (product_id, release_id, title, category, severity, status, report_count, affected_platforms, summary, first_seen_at, last_seen_at, trend, signature_key)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 'rising', ?)`,
        )
        .run(
          input.productId,
          input.releaseId,
          clusterTitle,
          analysis.issueCategory,
          analysis.severity,
          analysis.severity === 'critical' ? 'Confirmed' : 'Investigating',
          JSON.stringify([input.platform]),
          analysis.rootCauseSummary,
          createdAt,
          createdAt,
          signatureKey,
        );
      clusterId = Number(insertedCluster.lastInsertRowid);
    }
  }

  const insertedReport = db
    .prepare(
      `INSERT INTO feedback_reports
       (product_id, release_id, source, platform, author, title, content, sentiment, issue_category, severity, root_cause_summary, analysis_engine, cluster_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.productId,
      input.releaseId,
      input.source,
      input.platform,
      input.author,
      input.title,
      input.content,
      analysis.sentiment,
      analysis.issueCategory,
      analysis.severity,
      analysis.rootCauseSummary,
      analysis.analysisEngine,
      clusterId,
      createdAt,
    );

  const reportId = Number(insertedReport.lastInsertRowid);
  const updatedHealth = recalculateReleaseAndProductHealth(db, input.releaseId);

  // Trigger an alert on critical severity reports or when health status worsens on a watchlisted product
  const crossedToCritical = prevRelease && prevRelease.health_status !== 'Critical' && updatedHealth.status === 'Critical';
  const crossedToCaution =
    prevRelease && prevRelease.health_status === 'Safe' && updatedHealth.status === 'Caution' && product?.watchlisted === 1;

  if (product && (analysis.severity === 'critical' || crossedToCritical || crossedToCaution)) {
    const alertSeverity =
      analysis.severity === 'critical' || updatedHealth.status === 'Critical' ? 'critical' : 'warning';
    const alertTitle = crossedToCritical
      ? `${product.name} ${prevRelease?.version ?? ''} dropped to Critical`
      : analysis.severity === 'critical'
        ? `Critical ${analysis.issueCategory.replace('_', ' ')} report in ${product.name}`
        : `${product.name} ${prevRelease?.version ?? ''} moved to Caution`;

    const alertMessage = `${analysis.rootCauseSummary} Current health score: ${updatedHealth.score}/100 (${updatedHealth.recommendation}).`;

    db.prepare(
      `INSERT INTO alerts (product_id, release_id, issue_id, severity, title, message, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    ).run(input.productId, input.releaseId, clusterId, alertSeverity, alertTitle, alertMessage, createdAt);
    alertCreated = true;
  }

  return { reportId, clusterId, alertCreated, updatedHealth };
}
