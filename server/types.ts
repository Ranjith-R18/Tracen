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
export type AnalysisEngine = 'gemini' | 'heuristic';

export const PLATFORMS = ['Windows', 'macOS', 'Linux', 'iOS', 'Android', 'Console', 'Web'] as const;
export const RELEASE_TAGS = ['Security', 'Feature', 'Patch', 'Driver', 'Performance', 'Hotfix'] as const;
export const FEEDBACK_SOURCES = [
  'Reddit',
  'Steam',
  'GitHub',
  'App Store',
  'Play Store',
  'Vendor Forum',
  'Manual',
  'Live Feed',
] as const;

export interface ProductRecord {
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

export interface ReleaseRecord {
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

export interface FeedbackReportRecord {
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
  analysisEngine: AnalysisEngine;
  clusterId: number | null;
  clusterTitle?: string | null;
  createdAt: string;
}

export interface DetectedIssueRecord {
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

export interface AlertRecord {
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

export interface AnalysisResult {
  sentiment: Sentiment;
  issueCategory: IssueCategory;
  severity: Severity;
  rootCauseSummary: string;
  suggestedClusterTitle: string;
  analysisEngine: AnalysisEngine;
  fallbackReason?: string;
}
