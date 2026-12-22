export type ViewId = 'overview' | 'catalog' | 'compare' | 'issues' | 'alerts' | 'ingest';
export type ProductCategory = 'App' | 'Game' | 'Software';
export type HealthStatus = 'Safe' | 'Caution' | 'Critical';
export type Sentiment = 'positive' | 'neutral' | 'negative';
export type IssueCategory =
  | 'crash'
  | 'performance'
  | 'ui_bug'
  | 'security'
  | 'compatibility'
  | 'audio_video'
  | 'network'
  | 'none';
export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type IssueStatus = 'Investigating' | 'Confirmed' | 'Mitigated' | 'Resolved';
export type AlertSeverity = 'info' | 'warning' | 'critical';

export interface Product {
  id: number;
  slug: string;
  name: string;
  vendor: string;
  category: ProductCategory;
  platforms: string[];
  description: string;
  iconKey: string;
  watchlisted: boolean;
  latestVersion: string;
  healthScore: number;
  healthStatus: HealthStatus;
  recommendation: string;
  openIssuesCount: number;
  criticalIssuesCount: number;
  reportCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Release {
  id: number;
  productId: number;
  productName?: string;
  productCategory?: ProductCategory;
  version: string;
  releaseDate: string;
  changelogSummary: string;
  changelogNotes: string[];
  tags: string[];
  healthScore: number;
  healthStatus: HealthStatus;
  recommendation: string;
  reportCount: number;
  positiveCount: number;
  neutralCount: number;
  negativeCount: number;
  issueCount: number;
  createdAt: string;
}

export interface FeedbackReport {
  id: number;
  productId: number;
  productName?: string;
  releaseId: number;
  version?: string;
  source: string;
  platform: string;
  author: string;
  title: string;
  content: string;
  sentiment: Sentiment;
  issueCategory: IssueCategory;
  severity: Severity;
  rootCauseSummary: string;
  analysisEngine: 'gemini' | 'heuristic';
  clusterId: number | null;
  clusterTitle?: string | null;
  createdAt: string;
}

export interface DetectedIssue {
  id: number;
  productId: number;
  productName?: string;
  productCategory?: ProductCategory;
  releaseId: number;
  version?: string;
  title: string;
  category: IssueCategory;
  severity: Severity;
  status: IssueStatus;
  reportCount: number;
  affectedPlatforms: string[];
  summary: string;
  firstSeenAt: string;
  lastSeenAt: string;
  trend: 'rising' | 'stable' | 'declining';
  signatureKey: string;
}

export interface AlertItem {
  id: number;
  productId: number;
  productName?: string;
  productCategory?: ProductCategory;
  releaseId: number;
  version?: string;
  issueId: number | null;
  severity: AlertSeverity;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface OverviewData {
  kpis: {
    totalProducts: number;
    activeCriticalIssues: number;
    openIssues: number;
    avgHealthScore: number;
    reports24h: number;
    totalReports: number;
    unreadAlerts: number;
  };
  statusCounts: {
    Safe: number;
    Caution: number;
    Critical: number;
  };
  categoryHealth: Array<{
    category: ProductCategory;
    count: number;
    avgScore: number;
    critical: number;
    caution: number;
    safe: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    reports: number;
    clusters: number;
  }>;
  trends: Array<{
    date: string;
    label: string;
    positive: number;
    neutral: number;
    negative: number;
    total: number;
    stability: number;
  }>;
  topIssues: DetectedIssue[];
  watchlisted: Product[];
  recentAlerts: AlertItem[];
  aiMode: 'gemini' | 'heuristic';
}

export interface ComparisonResult {
  product: Product;
  releases: Release[];
  comparison: {
    fromRelease: Release;
    toRelease: Release;
    healthDelta: number;
    negativeRatioDelta: number;
    fromNegRatio: number;
    toNegRatio: number;
    addedNotes: string[];
    newlyIntroduced: DetectedIssue[];
    resolvedOrAbsent: DetectedIssue[];
    verdict: string;
  } | null;
}

export interface ProductDetailResponse {
  product: Product;
  releases: Release[];
  issues: DetectedIssue[];
  reports: FeedbackReport[];
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

export const ALL_PLATFORMS = ['Windows', 'macOS', 'Linux', 'iOS', 'Android', 'Console', 'Web'] as const;
export const ALL_ISSUE_CATEGORIES: IssueCategory[] = [
  'crash',
  'performance',
  'audio_video',
  'network',
  'compatibility',
  'ui_bug',
  'security',
];
export const ALL_RELEASE_TAGS = ['Security', 'Feature', 'Patch', 'Driver', 'Performance', 'Hotfix'] as const;
export const ALL_SOURCES = [
  'Reddit',
  'Steam',
  'GitHub',
  'App Store',
  'Play Store',
  'Vendor Forum',
  'Manual',
] as const;
