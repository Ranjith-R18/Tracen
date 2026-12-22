import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  getDb,
  ingestAnalyzedReport,
  safeJsonParse,
  slugify,
} from './server/db.ts';
import { analyzeFeedbackReport, getActiveAiMode } from './server/lib/ai-analyzer.ts';
import { generateSimulatedReport } from './server/lib/simulator.ts';
import { seedDatabase } from './server/seed.ts';
import type {
  AlertRecord,
  DetectedIssueRecord,
  FeedbackReportRecord,
  ProductCategory,
  ProductRecord,
  ReleaseRecord,
} from './server/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Initialize SQLite schema and seed realistic sample data on first run
seedDatabase(false);

const app = express();
app.use(express.json({ limit: '2mb' }));

// Disable x-powered-by header
app.disable('x-powered-by');

// Validation schemas
const createProductSchema = z.object({
  name: z.string().trim().min(2).max(80),
  vendor: z.string().trim().min(1).max(80),
  category: z.enum(['App', 'Game', 'Software']),
  platforms: z.array(z.string().trim().min(1).max(32)).min(1).max(8),
  description: z.string().trim().max(400).optional().default(''),
  watchlisted: z.boolean().optional().default(false),
  initialVersion: z.string().trim().min(1).max(40).optional().default('1.0.0'),
  initialChangelog: z.string().trim().max(500).optional().default('Initial tracked release baseline.'),
  initialTags: z.array(z.string().trim().min(1).max(24)).optional().default(['Feature']),
});

const patchProductSchema = z.object({
  watchlisted: z.boolean().optional(),
  description: z.string().trim().max(400).optional(),
  platforms: z.array(z.string().trim().min(1).max(32)).min(1).max(8).optional(),
});

const createReleaseSchema = z.object({
  productId: z.coerce.number().int().positive(),
  version: z.string().trim().min(1).max(48),
  releaseDate: z.string().trim().min(4).max(32).optional(),
  changelogSummary: z.string().trim().min(4).max(400),
  changelogNotes: z.array(z.string().trim().min(1).max(280)).max(20).optional().default([]),
  tags: z.array(z.string().trim().min(1).max(24)).max(6).optional().default(['Patch']),
});

const createReportSchema = z.object({
  productId: z.coerce.number().int().positive(),
  releaseId: z.coerce.number().int().positive(),
  source: z.string().trim().min(1).max(40).optional().default('Manual'),
  platform: z.string().trim().min(1).max(32).optional().default('Windows'),
  author: z.string().trim().min(1).max(60).optional().default('community_user'),
  title: z.string().trim().min(3).max(160),
  content: z.string().trim().min(5).max(2000),
});

const bulkReportSchema = z.object({
  productId: z.coerce.number().int().positive(),
  releaseId: z.coerce.number().int().positive(),
  format: z.enum(['json', 'csv']).optional().default('json'),
  payload: z.string().min(2).max(100000),
});

const simulateSchema = z.object({
  productId: z.coerce.number().int().positive().optional(),
  releaseId: z.coerce.number().int().positive().optional(),
  count: z.coerce.number().int().min(1).max(10).optional().default(3),
  bias: z.enum(['mixed', 'regression', 'positive']).optional().default('mixed'),
});

const patchIssueSchema = z.object({
  status: z.enum(['Investigating', 'Confirmed', 'Mitigated', 'Resolved']),
});

const patchAlertSchema = z.object({
  isRead: z.boolean(),
});

// Helper mappers
function mapProductRow(row: Record<string, unknown>, db = getDb()): ProductRecord {
  const id = Number(row.id);
  const issueCounts = db
    .prepare(
      `SELECT
        SUM(CASE WHEN status != 'Resolved' THEN 1 ELSE 0 END) as open_cnt,
        SUM(CASE WHEN status != 'Resolved' AND severity = 'critical' THEN 1 ELSE 0 END) as crit_cnt
       FROM detected_issues WHERE product_id = ?`,
    )
    .get(id) as { open_cnt: number | null; crit_cnt: number | null } | undefined;

  const reportCnt = (
    db.prepare('SELECT COUNT(*) as cnt FROM feedback_reports WHERE product_id = ?').get(id) as { cnt: number }
  ).cnt;

  return {
    id,
    slug: String(row.slug),
    name: String(row.name),
    vendor: String(row.vendor),
    category: row.category as ProductCategory,
    platforms: safeJsonParse<string[]>(row.platforms, []),
    description: String(row.description || ''),
    iconKey: String(row.icon_key || 'box'),
    watchlisted: Number(row.watchlisted) === 1,
    latestVersion: String(row.latest_version),
    healthScore: Number(row.health_score),
    healthStatus: row.health_status as ProductRecord['healthStatus'],
    recommendation: String(row.recommendation),
    openIssuesCount: Number(issueCounts?.open_cnt ?? 0),
    criticalIssuesCount: Number(issueCounts?.crit_cnt ?? 0),
    reportCount: reportCnt,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapReleaseRow(row: Record<string, unknown>, db = getDb()): ReleaseRecord {
  const id = Number(row.id);
  const sent = db
    .prepare(
      `SELECT
        SUM(CASE WHEN sentiment = 'positive' THEN 1 ELSE 0 END) as pos,
        SUM(CASE WHEN sentiment = 'neutral' THEN 1 ELSE 0 END) as neu,
        SUM(CASE WHEN sentiment = 'negative' THEN 1 ELSE 0 END) as neg
       FROM feedback_reports WHERE release_id = ?`,
    )
    .get(id) as { pos: number | null; neu: number | null; neg: number | null } | undefined;

  const issueCnt = (
    db.prepare('SELECT COUNT(*) as cnt FROM detected_issues WHERE release_id = ?').get(id) as { cnt: number }
  ).cnt;

  return {
    id,
    productId: Number(row.product_id),
    productName: row.product_name ? String(row.product_name) : undefined,
    productCategory: row.product_category ? (row.product_category as ProductCategory) : undefined,
    version: String(row.version),
    releaseDate: String(row.release_date),
    changelogSummary: String(row.changelog_summary),
    changelogNotes: safeJsonParse<string[]>(row.changelog_notes, []),
    tags: safeJsonParse<string[]>(row.tags, []),
    healthScore: Number(row.health_score),
    healthStatus: row.health_status as ReleaseRecord['healthStatus'],
    recommendation: String(row.recommendation),
    reportCount: Number(row.report_count),
    positiveCount: Number(sent?.pos ?? 0),
    neutralCount: Number(sent?.neu ?? 0),
    negativeCount: Number(sent?.neg ?? 0),
    issueCount: issueCnt,
    createdAt: String(row.created_at),
  };
}

function mapReportRow(row: Record<string, unknown>): FeedbackReportRecord {
  return {
    id: Number(row.id),
    productId: Number(row.product_id),
    productName: row.product_name ? String(row.product_name) : undefined,
    releaseId: Number(row.release_id),
    version: row.version ? String(row.version) : undefined,
    source: String(row.source),
    platform: String(row.platform),
    author: String(row.author),
    title: String(row.title),
    content: String(row.content),
    sentiment: row.sentiment as FeedbackReportRecord['sentiment'],
    issueCategory: row.issue_category as FeedbackReportRecord['issueCategory'],
    severity: row.severity as FeedbackReportRecord['severity'],
    rootCauseSummary: String(row.root_cause_summary),
    analysisEngine: row.analysis_engine as FeedbackReportRecord['analysisEngine'],
    clusterId: row.cluster_id !== null && row.cluster_id !== undefined ? Number(row.cluster_id) : null,
    clusterTitle: row.cluster_title ? String(row.cluster_title) : null,
    createdAt: String(row.created_at),
  };
}

function mapIssueRow(row: Record<string, unknown>): DetectedIssueRecord {
  return {
    id: Number(row.id),
    productId: Number(row.product_id),
    productName: row.product_name ? String(row.product_name) : undefined,
    productCategory: row.product_category ? (row.product_category as ProductCategory) : undefined,
    releaseId: Number(row.release_id),
    version: row.version ? String(row.version) : undefined,
    title: String(row.title),
    category: row.category as DetectedIssueRecord['category'],
    severity: row.severity as DetectedIssueRecord['severity'],
    status: row.status as DetectedIssueRecord['status'],
    reportCount: Number(row.report_count),
    affectedPlatforms: safeJsonParse<string[]>(row.affected_platforms, []),
    summary: String(row.summary),
    firstSeenAt: String(row.first_seen_at),
    lastSeenAt: String(row.last_seen_at),
    trend: row.trend as DetectedIssueRecord['trend'],
    signatureKey: String(row.signature_key),
  };
}

function mapAlertRow(row: Record<string, unknown>): AlertRecord {
  return {
    id: Number(row.id),
    productId: Number(row.product_id),
    productName: row.product_name ? String(row.product_name) : undefined,
    productCategory: row.product_category ? (row.product_category as ProductCategory) : undefined,
    releaseId: Number(row.release_id),
    version: row.version ? String(row.version) : undefined,
    issueId: row.issue_id !== null && row.issue_id !== undefined ? Number(row.issue_id) : null,
    severity: row.severity as AlertRecord['severity'],
    title: String(row.title),
    message: String(row.message),
    isRead: Number(row.is_read) === 1,
    createdAt: String(row.created_at),
  };
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

// ---------- API Routes ----------

app.get('/api/health', (_req: Request, res: Response) => {
  const db = getDb();
  const productCount = (db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number }).cnt;
  res.json({
    ok: true,
    database: 'sqlite',
    aiMode: getActiveAiMode(),
    trackedProducts: productCount,
  });
});

app.get('/api/overview', (_req: Request, res: Response) => {
  const db = getDb();
  const productRows = db.prepare('SELECT * FROM products ORDER BY health_score ASC, name ASC').all();
  const products = productRows.map((r) => mapProductRow(r, db));

  const totalProducts = products.length;
  const avgHealthScore =
    totalProducts > 0
      ? Math.round(products.reduce((sum, p) => sum + p.healthScore, 0) / totalProducts)
      : 0;

  const activeCriticalIssues = (
    db
      .prepare(
        "SELECT COUNT(*) as cnt FROM detected_issues WHERE severity = 'critical' AND status != 'Resolved'",
      )
      .get() as { cnt: number }
  ).cnt;

  const openIssues = (
    db.prepare("SELECT COUNT(*) as cnt FROM detected_issues WHERE status != 'Resolved'").get() as {
      cnt: number;
    }
  ).cnt;

  const cutoff24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const reports24h = (
    db.prepare('SELECT COUNT(*) as cnt FROM feedback_reports WHERE created_at >= ?').get(cutoff24h) as {
      cnt: number;
    }
  ).cnt;

  const totalReports = (
    db.prepare('SELECT COUNT(*) as cnt FROM feedback_reports').get() as { cnt: number }
  ).cnt;

  const unreadAlerts = (
    db.prepare('SELECT COUNT(*) as cnt FROM alerts WHERE is_read = 0').get() as { cnt: number }
  ).cnt;

  const statusCounts = {
    Safe: products.filter((p) => p.healthStatus === 'Safe').length,
    Caution: products.filter((p) => p.healthStatus === 'Caution').length,
    Critical: products.filter((p) => p.healthStatus === 'Critical').length,
  };

  // Issue category breakdown
  const catRows = db
    .prepare(
      `SELECT category, SUM(report_count) as reports, COUNT(*) as clusters
       FROM detected_issues
       WHERE status != 'Resolved'
       GROUP BY category
       ORDER BY reports DESC`,
    )
    .all() as Array<{ category: string; reports: number; clusters: number }>;

  // Daily report volume & average sentiment stability over last 14 days
  const allReports = db
    .prepare('SELECT created_at, sentiment, severity FROM feedback_reports ORDER BY created_at ASC')
    .all() as Array<{ created_at: string; sentiment: string; severity: string }>;

  const dailyBuckets = new Map<string, { date: string; label: string; positive: number; neutral: number; negative: number; scoreSum: number; count: number }>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400 * 1000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dailyBuckets.set(key, { date: key, label, positive: 0, neutral: 0, negative: 0, scoreSum: 0, count: 0 });
  }

  for (const r of allReports) {
    const key = r.created_at.slice(0, 10);
    const bucket = dailyBuckets.get(key);
    if (!bucket) continue;
    bucket.count += 1;
    if (r.sentiment === 'positive') {
      bucket.positive += 1;
      bucket.scoreSum += 94;
    } else if (r.sentiment === 'neutral') {
      bucket.neutral += 1;
      bucket.scoreSum += 74;
    } else {
      bucket.negative += 1;
      const pen = r.severity === 'critical' ? 18 : r.severity === 'high' ? 35 : r.severity === 'medium' ? 54 : 68;
      bucket.scoreSum += pen;
    }
  }

  let rollingHealth = avgHealthScore || 75;
  const trends = Array.from(dailyBuckets.values()).map((b) => {
    if (b.count > 0) {
      rollingHealth = Math.round(rollingHealth * 0.45 + (b.scoreSum / b.count) * 0.55);
    }
    return {
      date: b.date,
      label: b.label,
      positive: b.positive,
      neutral: b.neutral,
      negative: b.negative,
      total: b.count,
      stability: rollingHealth,
    };
  });

  // Category health averages
  const categoryHealth = (['App', 'Game', 'Software'] as ProductCategory[]).map((cat) => {
    const subset = products.filter((p) => p.category === cat);
    const avg = subset.length > 0 ? Math.round(subset.reduce((s, p) => s + p.healthScore, 0) / subset.length) : 0;
    return {
      category: cat,
      count: subset.length,
      avgScore: avg,
      critical: subset.filter((p) => p.healthStatus === 'Critical').length,
      caution: subset.filter((p) => p.healthStatus === 'Caution').length,
      safe: subset.filter((p) => p.healthStatus === 'Safe').length,
    };
  });

  // Active critical & high issues
  const topIssues = db
    .prepare(
      `SELECT i.*, p.name as product_name, p.category as product_category, r.version
       FROM detected_issues i
       JOIN products p ON p.id = i.product_id
       JOIN releases r ON r.id = i.release_id
       WHERE i.status != 'Resolved'
       ORDER BY
         CASE i.severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC,
         i.report_count DESC,
         i.last_seen_at DESC
       LIMIT 6`,
    )
    .all()
    .map(mapIssueRow);

  const watchlisted = products.filter((p) => p.watchlisted);

  const recentAlerts = db
    .prepare(
      `SELECT a.*, p.name as product_name, p.category as product_category, r.version
       FROM alerts a
       JOIN products p ON p.id = a.product_id
       JOIN releases r ON r.id = a.release_id
       ORDER BY a.created_at DESC
       LIMIT 5`,
    )
    .all()
    .map(mapAlertRow);

  res.json({
    kpis: {
      totalProducts,
      activeCriticalIssues,
      openIssues,
      avgHealthScore,
      reports24h,
      totalReports,
      unreadAlerts,
    },
    statusCounts,
    categoryHealth,
    categoryBreakdown: catRows,
    trends,
    topIssues,
    watchlisted,
    recentAlerts,
    aiMode: getActiveAiMode(),
  });
});

app.get('/api/products', (req: Request, res: Response) => {
  const db = getDb();
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const platform = typeof req.query.platform === 'string' ? req.query.platform.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const watchlisted = req.query.watchlisted === 'true';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const rows = db.prepare('SELECT * FROM products ORDER BY name ASC').all();
  let items = rows.map((r) => mapProductRow(r, db));

  if (category && ['App', 'Game', 'Software'].includes(category)) {
    items = items.filter((p) => p.category === category);
  }
  if (platform && platform !== 'All') {
    items = items.filter((p) => p.platforms.includes(platform));
  }
  if (status && ['Safe', 'Caution', 'Critical'].includes(status)) {
    items = items.filter((p) => p.healthStatus === status);
  }
  if (watchlisted) {
    items = items.filter((p) => p.watchlisted);
  }
  if (search) {
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.vendor.toLowerCase().includes(search) ||
        p.description.toLowerCase().includes(search) ||
        p.latestVersion.toLowerCase().includes(search),
    );
  }

  res.json({ products: items });
});

app.post('/api/products', (req: Request, res: Response) => {
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid product payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const data = parsed.data;
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  let slug = slugify(data.name);
  const existing = db.prepare('SELECT id FROM products WHERE slug = ?').get(slug);
  if (existing) {
    slug = `${slug}-${Math.floor(100 + Math.random() * 899)}`;
  }

  const defaultIcon =
    data.category === 'Game' ? 'gamepad-2' : data.category === 'Software' ? 'cpu' : 'box';

  const insertProd = db
    .prepare(
      `INSERT INTO products
       (slug, name, vendor, category, platforms, description, icon_key, watchlisted, latest_version, health_score, health_status, recommendation, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 94, 'Safe', 'Safe to Update', ?, ?)`,
    )
    .run(
      slug,
      data.name,
      data.vendor,
      data.category,
      JSON.stringify(data.platforms),
      data.description,
      defaultIcon,
      data.watchlisted ? 1 : 0,
      data.initialVersion,
      now,
      now,
    );

  const productId = Number(insertProd.lastInsertRowid);

  db.prepare(
    `INSERT INTO releases
     (product_id, version, release_date, changelog_summary, changelog_notes, tags, health_score, health_status, recommendation, report_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 94, 'Safe', 'Safe to Update', 0, ?)`,
  ).run(
    productId,
    data.initialVersion,
    today,
    data.initialChangelog,
    JSON.stringify([data.initialChangelog]),
    JSON.stringify(data.initialTags),
    now,
  );

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  res.status(201).json({ product: mapProductRow(created!, db) });
});

app.get('/api/products/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid product id' });
    return;
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!row) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const releases = db
    .prepare(
      `SELECT r.*, p.name as product_name, p.category as product_category
       FROM releases r JOIN products p ON p.id = r.product_id
       WHERE r.product_id = ?
       ORDER BY r.release_date DESC, r.id DESC`,
    )
    .all(id)
    .map((r) => mapReleaseRow(r, db));

  const issues = db
    .prepare(
      `SELECT i.*, p.name as product_name, p.category as product_category, r.version
       FROM detected_issues i
       JOIN products p ON p.id = i.product_id
       JOIN releases r ON r.id = i.release_id
       WHERE i.product_id = ?
       ORDER BY i.last_seen_at DESC`,
    )
    .all(id)
    .map(mapIssueRow);

  const reports = db
    .prepare(
      `SELECT f.*, p.name as product_name, r.version, i.title as cluster_title
       FROM feedback_reports f
       JOIN products p ON p.id = f.product_id
       JOIN releases r ON r.id = f.release_id
       LEFT JOIN detected_issues i ON i.id = f.cluster_id
       WHERE f.product_id = ?
       ORDER BY f.created_at DESC
       LIMIT 30`,
    )
    .all(id)
    .map(mapReportRow);

  res.json({
    product: mapProductRow(row, db),
    releases,
    issues,
    reports,
  });
});

app.patch('/api/products/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid product id' });
    return;
  }
  const parsed = patchProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const nextWatch =
    parsed.data.watchlisted !== undefined ? (parsed.data.watchlisted ? 1 : 0) : Number(existing.watchlisted);
  const nextDesc =
    parsed.data.description !== undefined ? parsed.data.description : String(existing.description);
  const nextPlatforms =
    parsed.data.platforms !== undefined ? JSON.stringify(parsed.data.platforms) : String(existing.platforms);

  db.prepare(
    'UPDATE products SET watchlisted = ?, description = ?, platforms = ?, updated_at = ? WHERE id = ?',
  ).run(nextWatch, nextDesc, nextPlatforms, new Date().toISOString(), id);

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json({ product: mapProductRow(updated!, db) });
});

app.delete('/api/products/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid product id' });
    return;
  }
  const db = getDb();
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  res.json({ deleted: true, id });
});

app.get('/api/releases', (req: Request, res: Response) => {
  const db = getDb();
  const productId = req.query.productId ? Number(req.query.productId) : null;
  const tag = typeof req.query.tag === 'string' ? req.query.tag.trim() : '';

  let rows: Record<string, unknown>[];
  if (productId && Number.isInteger(productId) && productId > 0) {
    rows = db
      .prepare(
        `SELECT r.*, p.name as product_name, p.category as product_category
         FROM releases r JOIN products p ON p.id = r.product_id
         WHERE r.product_id = ?
         ORDER BY r.release_date DESC, r.id DESC`,
      )
      .all(productId);
  } else {
    rows = db
      .prepare(
        `SELECT r.*, p.name as product_name, p.category as product_category
         FROM releases r JOIN products p ON p.id = r.product_id
         ORDER BY r.release_date DESC, r.id DESC`,
      )
      .all();
  }

  let releases = rows.map((r) => mapReleaseRow(r, db));
  if (tag && tag !== 'All') {
    releases = releases.filter((r) => r.tags.includes(tag));
  }

  res.json({ releases });
});

app.post('/api/releases', (req: Request, res: Response) => {
  const parsed = createReleaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid release payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const data = parsed.data;
  const product = db.prepare('SELECT id, name FROM products WHERE id = ?').get(data.productId) as
    | { id: number; name: string }
    | undefined;

  if (!product) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const duplicate = db
    .prepare('SELECT id FROM releases WHERE product_id = ? AND version = ?')
    .get(data.productId, data.version);

  if (duplicate) {
    res.status(409).json({ error: `Version ${data.version} already exists for ${product.name}` });
    return;
  }

  const now = new Date().toISOString();
  const releaseDate = data.releaseDate && /^\d{4}-\d{2}-\d{2}/.test(data.releaseDate)
    ? data.releaseDate.slice(0, 10)
    : now.slice(0, 10);

  const notes = data.changelogNotes.length > 0 ? data.changelogNotes : [data.changelogSummary];

  const inserted = db
    .prepare(
      `INSERT INTO releases
       (product_id, version, release_date, changelog_summary, changelog_notes, tags, health_score, health_status, recommendation, report_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 94, 'Safe', 'Safe to Update', 0, ?)`,
    )
    .run(
      data.productId,
      data.version,
      releaseDate,
      data.changelogSummary,
      JSON.stringify(notes),
      JSON.stringify(data.tags),
      now,
    );

  const releaseId = Number(inserted.lastInsertRowid);

  // Update product's latest version if this release is newer or latest
  const latestRel = db
    .prepare(
      'SELECT version, health_score, health_status, recommendation FROM releases WHERE product_id = ? ORDER BY release_date DESC, id DESC LIMIT 1',
    )
    .get(data.productId) as {
    version: string;
    health_score: number;
    health_status: string;
    recommendation: string;
  };

  db.prepare(
    `UPDATE products
     SET latest_version = ?, health_score = ?, health_status = ?, recommendation = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    latestRel.version,
    latestRel.health_score,
    latestRel.health_status,
    latestRel.recommendation,
    now,
    data.productId,
  );

  const row = db
    .prepare(
      `SELECT r.*, p.name as product_name, p.category as product_category
       FROM releases r JOIN products p ON p.id = r.product_id
       WHERE r.id = ?`,
    )
    .get(releaseId);

  res.status(201).json({ release: mapReleaseRow(row!, db) });
});

app.get('/api/compare', (req: Request, res: Response) => {
  const db = getDb();
  const productId = Number(req.query.productId);
  const fromReleaseId = Number(req.query.fromReleaseId);
  const toReleaseId = Number(req.query.toReleaseId);

  if (!Number.isInteger(productId) || productId <= 0) {
    res.status(400).json({ error: 'Valid productId is required' });
    return;
  }

  const productRow = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!productRow) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const releaseRows = db
    .prepare(
      `SELECT r.*, p.name as product_name, p.category as product_category
       FROM releases r JOIN products p ON p.id = r.product_id
       WHERE r.product_id = ?
       ORDER BY r.release_date ASC, r.id ASC`,
    )
    .all(productId);

  if (releaseRows.length < 2) {
    res.json({
      product: mapProductRow(productRow, db),
      releases: releaseRows.map((r) => mapReleaseRow(r, db)),
      comparison: null,
    });
    return;
  }

  const fromRow =
    releaseRows.find((r) => Number(r.id) === fromReleaseId) ?? releaseRows[releaseRows.length - 2];
  const toRow =
    releaseRows.find((r) => Number(r.id) === toReleaseId) ?? releaseRows[releaseRows.length - 1];

  const fromRelease = mapReleaseRow(fromRow, db);
  const toRelease = mapReleaseRow(toRow, db);

  const fromIssues = db
    .prepare(
      `SELECT i.*, p.name as product_name, p.category as product_category, r.version
       FROM detected_issues i
       JOIN products p ON p.id = i.product_id
       JOIN releases r ON r.id = i.release_id
       WHERE i.release_id = ?`,
    )
    .all(fromRelease.id)
    .map(mapIssueRow);

  const toIssues = db
    .prepare(
      `SELECT i.*, p.name as product_name, p.category as product_category, r.version
       FROM detected_issues i
       JOIN products p ON p.id = i.product_id
       JOIN releases r ON r.id = i.release_id
       WHERE i.release_id = ?`,
    )
    .all(toRelease.id)
    .map(mapIssueRow);

  const toTitles = new Set(toIssues.map((i) => i.title.toLowerCase()));
  const fromTitles = new Set(fromIssues.map((i) => i.title.toLowerCase()));

  const newlyIntroduced = toIssues.filter((i) => !fromTitles.has(i.title.toLowerCase()));
  const resolvedOrAbsent = fromIssues.filter(
    (i) => !toTitles.has(i.title.toLowerCase()) || i.status === 'Resolved',
  );

  const fromNegRatio =
    fromRelease.reportCount > 0 ? Math.round((fromRelease.negativeCount / fromRelease.reportCount) * 100) : 0;
  const toNegRatio =
    toRelease.reportCount > 0 ? Math.round((toRelease.negativeCount / toRelease.reportCount) * 100) : 0;

  const addedNotes = toRelease.changelogNotes.filter((n) => !fromRelease.changelogNotes.includes(n));

  res.json({
    product: mapProductRow(productRow, db),
    releases: releaseRows.map((r) => mapReleaseRow(r, db)),
    comparison: {
      fromRelease,
      toRelease,
      healthDelta: toRelease.healthScore - fromRelease.healthScore,
      negativeRatioDelta: toNegRatio - fromNegRatio,
      fromNegRatio,
      toNegRatio,
      addedNotes,
      newlyIntroduced,
      resolvedOrAbsent,
      verdict:
        toRelease.healthScore - fromRelease.healthScore <= -15
          ? 'Significant stability regression detected'
          : toRelease.healthScore - fromRelease.healthScore >= 10
            ? 'Clear stability improvement over prior build'
            : 'Comparable stability across both builds',
    },
  });
});

app.get('/api/reports', (req: Request, res: Response) => {
  const db = getDb();
  const productId = req.query.productId ? Number(req.query.productId) : null;
  const releaseId = req.query.releaseId ? Number(req.query.releaseId) : null;
  const sentiment = typeof req.query.sentiment === 'string' ? req.query.sentiment.trim() : '';
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (productId && Number.isInteger(productId)) {
    conditions.push('f.product_id = ?');
    params.push(productId);
  }
  if (releaseId && Number.isInteger(releaseId)) {
    conditions.push('f.release_id = ?');
    params.push(releaseId);
  }
  if (sentiment && ['positive', 'neutral', 'negative'].includes(sentiment)) {
    conditions.push('f.sentiment = ?');
    params.push(sentiment);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT f.*, p.name as product_name, r.version, i.title as cluster_title
       FROM feedback_reports f
       JOIN products p ON p.id = f.product_id
       JOIN releases r ON r.id = f.release_id
       LEFT JOIN detected_issues i ON i.id = f.cluster_id
       ${where}
       ORDER BY f.created_at DESC, f.id DESC
       LIMIT ?`,
    )
    .all(...params, limit);

  res.json({ reports: rows.map(mapReportRow) });
});

app.post('/api/reports', async (req: Request, res: Response) => {
  const parsed = createReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid report payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const data = parsed.data;

  const relRow = db
    .prepare(
      `SELECT r.id, r.version, p.id as product_id, p.name as product_name
       FROM releases r JOIN products p ON p.id = r.product_id
       WHERE r.id = ? AND p.id = ?`,
    )
    .get(data.releaseId, data.productId) as
    | { id: number; version: string; product_id: number; product_name: string }
    | undefined;

  if (!relRow) {
    res.status(404).json({ error: 'Product or release not found' });
    return;
  }

  const analysis = await analyzeFeedbackReport({
    productName: relRow.product_name,
    version: relRow.version,
    title: data.title,
    content: data.content,
    platform: data.platform,
  });

  const outcome = ingestAnalyzedReport(db, data, analysis);
  const reportRow = db
    .prepare(
      `SELECT f.*, p.name as product_name, r.version, i.title as cluster_title
       FROM feedback_reports f
       JOIN products p ON p.id = f.product_id
       JOIN releases r ON r.id = f.release_id
       LEFT JOIN detected_issues i ON i.id = f.cluster_id
       WHERE f.id = ?`,
    )
    .get(outcome.reportId);

  res.status(201).json({
    report: mapReportRow(reportRow!),
    analysis,
    clusterId: outcome.clusterId,
    alertCreated: outcome.alertCreated,
    updatedHealth: outcome.updatedHealth,
  });
});

app.post('/api/reports/bulk', async (req: Request, res: Response) => {
  const parsed = bulkReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bulk import payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const data = parsed.data;

  const relRow = db
    .prepare(
      `SELECT r.id, r.version, p.id as product_id, p.name as product_name
       FROM releases r JOIN products p ON p.id = r.product_id
       WHERE r.id = ? AND p.id = ?`,
    )
    .get(data.releaseId, data.productId) as
    | { id: number; version: string; product_id: number; product_name: string }
    | undefined;

  if (!relRow) {
    res.status(404).json({ error: 'Product or release not found' });
    return;
  }

  type DraftItem = { title: string; content: string; source?: string; platform?: string; author?: string };
  let items: DraftItem[] = [];

  try {
    if (data.format === 'json') {
      const json = JSON.parse(data.payload);
      if (!Array.isArray(json)) {
        res.status(400).json({ error: 'JSON payload must be an array of report objects.' });
        return;
      }
      items = json
        .map((entry) => ({
          title: String(entry?.title ?? '').trim(),
          content: String(entry?.content ?? '').trim(),
          source: entry?.source ? String(entry.source).trim() : 'Manual',
          platform: entry?.platform ? String(entry.platform).trim() : 'Windows',
          author: entry?.author ? String(entry.author).trim() : 'bulk_import',
        }))
        .filter((e) => e.title.length >= 3 && e.content.length >= 5);
    } else {
      const lines = data.payload
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const startIdx = lines[0]?.toLowerCase().includes('title') ? 1 : 0;
      for (let i = startIdx; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        if (cols.length < 2) continue;
        const [title, content, platform = 'Windows', source = 'Manual', author = 'csv_import'] = cols;
        if (title.length >= 3 && content.length >= 5) {
          items.push({ title, content, platform, source, author });
        }
      }
    }
  } catch {
    res.status(400).json({ error: 'Could not parse payload. Check JSON or CSV syntax.' });
    return;
  }

  if (items.length === 0) {
    res.status(400).json({ error: 'No valid reports found (each needs title and content).' });
    return;
  }

  // Cap batch size for safety and latency
  const capped = items.slice(0, 25);
  let alertsTriggered = 0;
  let lastHealth = { score: 94, status: 'Safe', recommendation: 'Safe to Update' };
  const importedIds: number[] = [];

  for (const item of capped) {
    const analysis = await analyzeFeedbackReport({
      productName: relRow.product_name,
      version: relRow.version,
      title: item.title,
      content: item.content,
      platform: item.platform || 'Windows',
    });
    const outcome = ingestAnalyzedReport(
      db,
      {
        productId: data.productId,
        releaseId: data.releaseId,
        source: item.source || 'Manual',
        platform: item.platform || 'Windows',
        author: item.author || 'bulk_import',
        title: item.title,
        content: item.content,
      },
      analysis,
    );
    importedIds.push(outcome.reportId);
    if (outcome.alertCreated) alertsTriggered += 1;
    lastHealth = outcome.updatedHealth;
  }

  res.status(201).json({
    importedCount: importedIds.length,
    alertsTriggered,
    updatedHealth: lastHealth,
  });
});

app.post('/api/simulate', async (req: Request, res: Response) => {
  const parsed = simulateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid simulation parameters' });
    return;
  }

  const db = getDb();
  const { productId, releaseId, count, bias } = parsed.data;

  const candidateReleases = db
    .prepare(
      `SELECT r.id as release_id, r.version, p.id as product_id, p.name as product_name, p.platforms
       FROM releases r
       JOIN products p ON p.id = r.product_id
       ${productId ? 'WHERE p.id = ?' : ''}
       ORDER BY r.release_date DESC, r.id DESC`,
    )
    .all(...(productId ? [productId] : [])) as Array<{
    release_id: number;
    version: string;
    product_id: number;
    product_name: string;
    platforms: string;
  }>;

  if (candidateReleases.length === 0) {
    res.status(404).json({ error: 'No matching releases available to simulate' });
    return;
  }

  const results: Array<{
    report: FeedbackReportRecord;
    alertCreated: boolean;
    updatedHealth: { score: number; status: string; recommendation: string };
  }> = [];

  for (let i = 0; i < count; i++) {
    const target = releaseId
      ? candidateReleases.find((c) => c.release_id === releaseId) ?? candidateReleases[0]
      : candidateReleases[Math.floor(Math.random() * Math.min(candidateReleases.length, 12))];

    const platforms = safeJsonParse<string[]>(target.platforms, ['Windows']);
    const draft = generateSimulatedReport({
      productName: target.product_name,
      version: target.version,
      platforms,
      bias,
    });

    const analysis = await analyzeFeedbackReport({
      productName: target.product_name,
      version: target.version,
      title: draft.title,
      content: draft.content,
      platform: draft.platform,
    });

    const outcome = ingestAnalyzedReport(
      db,
      {
        productId: target.product_id,
        releaseId: target.release_id,
        source: draft.source,
        platform: draft.platform,
        author: draft.author,
        title: draft.title,
        content: draft.content,
      },
      analysis,
    );

    const repRow = db
      .prepare(
        `SELECT f.*, p.name as product_name, r.version, i.title as cluster_title
         FROM feedback_reports f
         JOIN products p ON p.id = f.product_id
         JOIN releases r ON r.id = f.release_id
         LEFT JOIN detected_issues i ON i.id = f.cluster_id
         WHERE f.id = ?`,
      )
      .get(outcome.reportId);

    results.push({
      report: mapReportRow(repRow!),
      alertCreated: outcome.alertCreated,
      updatedHealth: outcome.updatedHealth,
    });
  }

  res.status(201).json({
    simulatedCount: results.length,
    alertsTriggered: results.filter((r) => r.alertCreated).length,
    results,
  });
});

app.get('/api/issues', (req: Request, res: Response) => {
  const db = getDb();
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const severity = typeof req.query.severity === 'string' ? req.query.severity.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const productId = req.query.productId ? Number(req.query.productId) : null;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const rows = db
    .prepare(
      `SELECT i.*, p.name as product_name, p.category as product_category, r.version
       FROM detected_issues i
       JOIN products p ON p.id = i.product_id
       JOIN releases r ON r.id = i.release_id
       ORDER BY
         CASE i.severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC,
         i.report_count DESC,
         i.last_seen_at DESC`,
    )
    .all();

  let issues = rows.map(mapIssueRow);
  if (status && status !== 'All') {
    issues = issues.filter((i) => i.status === status);
  }
  if (severity && severity !== 'All') {
    issues = issues.filter((i) => i.severity === severity);
  }
  if (category && category !== 'All') {
    issues = issues.filter((i) => i.category === category);
  }
  if (productId && Number.isInteger(productId)) {
    issues = issues.filter((i) => i.productId === productId);
  }
  if (search) {
    issues = issues.filter(
      (i) =>
        i.title.toLowerCase().includes(search) ||
        i.summary.toLowerCase().includes(search) ||
        (i.productName || '').toLowerCase().includes(search),
    );
  }

  res.json({ issues });
});

app.get('/api/issues/:id/reports', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid issue id' });
    return;
  }
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT f.*, p.name as product_name, r.version, i.title as cluster_title
       FROM feedback_reports f
       JOIN products p ON p.id = f.product_id
       JOIN releases r ON r.id = f.release_id
       LEFT JOIN detected_issues i ON i.id = f.cluster_id
       WHERE f.cluster_id = ?
       ORDER BY f.created_at DESC`,
    )
    .all(id);
  res.json({ reports: rows.map(mapReportRow) });
});

app.patch('/api/issues/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid issue id' });
    return;
  }
  const parsed = patchIssueSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid issue status' });
    return;
  }

  const db = getDb();
  const nextTrend = parsed.data.status === 'Resolved' || parsed.data.status === 'Mitigated' ? 'declining' : undefined;
  const info = nextTrend
    ? db.prepare('UPDATE detected_issues SET status = ?, trend = ? WHERE id = ?').run(parsed.data.status, nextTrend, id)
    : db.prepare('UPDATE detected_issues SET status = ? WHERE id = ?').run(parsed.data.status, id);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Issue not found' });
    return;
  }

  const updated = db
    .prepare(
      `SELECT i.*, p.name as product_name, p.category as product_category, r.version
       FROM detected_issues i
       JOIN products p ON p.id = i.product_id
       JOIN releases r ON r.id = i.release_id
       WHERE i.id = ?`,
    )
    .get(id);

  res.json({ issue: mapIssueRow(updated!) });
});

app.get('/api/alerts', (req: Request, res: Response) => {
  const db = getDb();
  const unreadOnly = req.query.unread === 'true';
  const severity = typeof req.query.severity === 'string' ? req.query.severity.trim() : '';

  const rows = db
    .prepare(
      `SELECT a.*, p.name as product_name, p.category as product_category, r.version
       FROM alerts a
       JOIN products p ON p.id = a.product_id
       JOIN releases r ON r.id = a.release_id
       ORDER BY a.created_at DESC, a.id DESC`,
    )
    .all();

  let alerts = rows.map(mapAlertRow);
  if (unreadOnly) alerts = alerts.filter((a) => !a.isRead);
  if (severity && ['info', 'warning', 'critical'].includes(severity)) {
    alerts = alerts.filter((a) => a.severity === severity);
  }

  const unreadCount = alerts.filter((a) => !a.isRead).length;
  res.json({ alerts, unreadCount });
});

app.patch('/api/alerts/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid alert id' });
    return;
  }
  const parsed = patchAlertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid alert update' });
    return;
  }
  const db = getDb();
  const info = db
    .prepare('UPDATE alerts SET is_read = ? WHERE id = ?')
    .run(parsed.data.isRead ? 1 : 0, id);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Alert not found' });
    return;
  }
  res.json({ id, isRead: parsed.data.isRead });
});

app.post('/api/alerts/read-all', (_req: Request, res: Response) => {
  const db = getDb();
  db.prepare('UPDATE alerts SET is_read = 1').run();
  res.json({ ok: true });
});

// Unknown API routes return 404 JSON
app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TRACEN server listening on http://localhost:${PORT} (AI mode: ${getActiveAiMode()})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TRACEN server:', err);
  process.exit(1);
});
