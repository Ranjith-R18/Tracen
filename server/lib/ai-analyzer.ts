import { GoogleGenAI } from '@google/genai';
import type { AnalysisResult, IssueCategory, Sentiment, Severity } from '../types.ts';

const VALID_SENTIMENTS: Sentiment[] = ['positive', 'neutral', 'negative'];
const VALID_CATEGORIES: IssueCategory[] = [
  'crash',
  'performance',
  'ui_bug',
  'security',
  'compatibility',
  'audio_video',
  'network',
  'none',
];
const VALID_SEVERITIES: Severity[] = ['low', 'medium', 'high', 'critical'];

const GEMINI_KEY = process.env.GEMINI_API_KEY?.trim() || '';
const HAS_REAL_GEMINI_KEY =
  GEMINI_KEY.length > 10 &&
  GEMINI_KEY !== 'MY_GEMINI_API_KEY' &&
  !GEMINI_KEY.toLowerCase().includes('placeholder');

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (!HAS_REAL_GEMINI_KEY) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: GEMINI_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export function getActiveAiMode(): 'gemini' | 'heuristic' {
  return HAS_REAL_GEMINI_KEY ? 'gemini' : 'heuristic';
}

interface HeuristicRule {
  category: IssueCategory;
  keywords: RegExp;
  defaultSeverity: Severity;
  clusterLabel: string;
  rootCause: string;
}

const HEURISTIC_RULES: HeuristicRule[] = [
  {
    category: 'security',
    keywords: /\b(cve|vulnerability|exploit|bypass|token leak|xss|auth bypass|privilege escalation|hijack|malware|insecure|zero-day|credential|password leak|session leak)\b/i,
    defaultSeverity: 'critical',
    clusterLabel: 'Security regression or exposed session path',
    rootCause: 'Potential security or authentication boundary regression introduced in this build.',
  },
  {
    category: 'crash',
    keywords: /\b(crash|crashes|crashing|ctd|desktop crash|bsod|blue screen|kernel panic|freeze|freezes|frozen|hard lock|segfault|corrupt|corruption|save file|save lost|infinite loop|login loop|won't launch|fails to launch|bootloop|deadlock|force close)\b/i,
    defaultSeverity: 'high',
    clusterLabel: 'Application crash or freeze on updated build',
    rootCause: 'Process instability, unhandled exception, or launch regression triggered after updating.',
  },
  {
    category: 'performance',
    keywords: /\b(fps|frame drop|stutter|stuttering|shader stutter|memory leak|ram usage|cpu spike|100% cpu|gpu spike|battery drain|overheat|lag|laggy|slow|sluggish|latency spike|thermal|hangs|chug|frame time|microstutter)\b/i,
    defaultSeverity: 'medium',
    clusterLabel: 'Performance degradation or resource spike',
    rootCause: 'Resource utilization regression causing frame-time variance, memory growth, or battery drain.',
  },
  {
    category: 'audio_video',
    keywords: /\b(audio|sound|mic|microphone|crackle|crackling|desync|hdr|flicker|flickering|black screen|artifact|artifacts|screen tear|codec|video playback|bluetooth audio|no sound|muted|distortion|dlss|ray tracing|visual glitch)\b/i,
    defaultSeverity: 'medium',
    clusterLabel: 'Audio or display rendering anomaly',
    rootCause: 'Media pipeline, driver shader, or audio device synchronization fault in this release.',
  },
  {
    category: 'network',
    keywords: /\b(disconnect|disconnects|timeout|packet loss|ping|desync|sync fail|offline|dns|wifi|wi-fi|websocket|server error|503|502|login fail|sign-in fail|rate limit|reconnect|lobby drop|matchmaking)\b/i,
    defaultSeverity: 'medium',
    clusterLabel: 'Connectivity or sync timeout issue',
    rootCause: 'Network handshake, session keep-alive, or remote sync failure reported post-update.',
  },
  {
    category: 'compatibility',
    keywords: /\b(incompatible|broken plugin|extension broken|mod broken|won't run on|driver conflict|deprecated|anti-cheat|overlay conflict|hdr broken|unsupported os|fails on macos|fails on linux|broken on windows|broken on ios)\b/i,
    defaultSeverity: 'medium',
    clusterLabel: 'Platform or extension compatibility break',
    rootCause: 'OS API, driver interface, or plugin contract change breaking existing setups.',
  },
  {
    category: 'ui_bug',
    keywords: /\b(ui|layout|overlap|clipped|misaligned|dark mode|contrast|button missing|modal|scrollbar|tooltip|font|rendering glitch|flickering menu|unclickable|cursor|shortcut broken|notification badge|blank pane)\b/i,
    defaultSeverity: 'low',
    clusterLabel: 'UI layout or interaction glitch',
    rootCause: 'Visual layout or input-handling regression affecting interface controls.',
  },
];

const POSITIVE_PATTERN =
  /\b(smooth|fast|faster|fixed|resolved|stable|great|awesome|improved|love|snappy|no issues|clean update|solid|rock solid|much better|boost|higher fps|lower latency|battery is better|zero crashes)\b/i;

const NEGATIVE_PATTERN =
  /\b(broken|worse|bug|buggy|issue|problem|fail|failed|failing|error|unusable|rollback|reverted|revert|downgrade|regressed|regression|annoying|terrible|frustrating|lost|corrupted|crashes|crash|freezes|stutter|leak|drain)\b/i;

const CRITICAL_BOOST_PATTERN =
  /\b(bsod|blue screen|kernel panic|save.?file.?corrupt|data loss|bricked|brick|won't boot|bootloop|zero-day|rce|auth bypass|rollback immediately|unplayable|100% crash|every time|widespread|completely broken|hard crash)\b/i;

const HIGH_BOOST_PATTERN =
  /\b(crash|ctd|freeze|frozen|login loop|memory leak|constant|severe|major|critical|broken workflow|fails to launch|black screen|severe stutter|massive fps drop)\b/i;

/**
 * Deterministic local NLP/keyword classifier that works 100% offline with zero external keys.
 */
export function analyzeFeedbackHeuristic(title: string, content: string, fallbackReason?: string): AnalysisResult {
  const combined = `${title} ${content}`.trim();
  const lower = combined.toLowerCase();
  const sanitizedLower = lower.replace(
    /\b(zero|no|without|never|free of|none of the)\s+(any\s+)?(crashes|crash|bugs|bug|issues|issue|errors|error|freezes|freeze|stutter|stutters|lag|leaks|leak|flicker|disconnects|packet loss|dropouts)\b/gi,
    ' ',
  );

  let matchedRule: HeuristicRule | null = null;
  let bestHits = 0;

  for (const rule of HEURISTIC_RULES) {
    const matches = sanitizedLower.match(new RegExp(rule.keywords.source, 'gi'));
    const hits = matches ? matches.length : 0;
    if (hits > bestHits) {
      bestHits = hits;
      matchedRule = rule;
    }
  }

  const posHits = (lower.match(new RegExp(POSITIVE_PATTERN.source, 'gi')) || []).length;
  const negHits = (sanitizedLower.match(new RegExp(NEGATIVE_PATTERN.source, 'gi')) || []).length;
  const isCritical = CRITICAL_BOOST_PATTERN.test(sanitizedLower);
  const isHigh = HIGH_BOOST_PATTERN.test(sanitizedLower);

  let sentiment: Sentiment = 'neutral';
  if (matchedRule && !(/\bfixed\b|\bresolved\b|\bno longer\b/i.test(lower) && posHits >= 1 && negHits === 0)) {
    sentiment = posHits > negHits + 1 && !isCritical && !isHigh ? 'neutral' : 'negative';
  } else if (posHits > negHits) {
    sentiment = 'positive';
  } else if (negHits > posHits) {
    sentiment = 'negative';
  }

  // If feedback says an issue was fixed cleanly, treat as positive with no active issue category.
  if (/\b(fixed|resolved|no longer crashes|memory leak is gone|smooth again)\b/i.test(lower) && negHits <= 1 && !isCritical) {
    sentiment = 'positive';
    matchedRule = null;
  }

  const issueCategory: IssueCategory = sentiment === 'positive' ? 'none' : matchedRule?.category ?? 'none';

  let severity: Severity = 'low';
  if (issueCategory === 'none' && sentiment !== 'negative') {
    severity = 'low';
  } else if (isCritical || (matchedRule?.category === 'security' && sentiment === 'negative')) {
    severity = 'critical';
  } else if (isHigh || (matchedRule?.defaultSeverity === 'high' && sentiment === 'negative')) {
    severity = 'high';
  } else if (matchedRule) {
    severity = matchedRule.defaultSeverity;
  } else if (sentiment === 'negative') {
    severity = 'medium';
  }

  const suggestedClusterTitle =
    issueCategory === 'none'
      ? ''
      : buildConciseClusterTitle(title, matchedRule?.clusterLabel ?? 'Post-update user issue');

  const rootCauseSummary =
    sentiment === 'positive'
      ? 'Positive post-update feedback reporting stable behavior or resolved prior defects.'
      : matchedRule?.rootCause ?? 'User reported a negative post-update experience requiring triage.';

  return {
    sentiment,
    issueCategory,
    severity,
    rootCauseSummary,
    suggestedClusterTitle,
    analysisEngine: 'heuristic',
    fallbackReason,
  };
}

function buildConciseClusterTitle(title: string, fallback: string): string {
  const cleaned = title
    .replace(/^(bug|issue|crash|help|psa|warning|regression)[:\-\s]+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length >= 10 && cleaned.length <= 68) {
    return cleaned;
  }
  return fallback;
}

/**
 * Generates a normalized signature key so similar reports automatically merge into one issue cluster.
 */
export function buildClusterSignature(
  productId: number,
  releaseId: number,
  category: IssueCategory,
  title: string,
  content: string,
): string {
  const text = `${title} ${content}`.toLowerCase();
  const tokenMap: Array<[string, RegExp]> = [
    ['dx12-shader', /shader|dx12|directx|pipeline cache|stutter/],
    ['memory-leak', /memory leak|ram usage|out of memory|oom|idle.*ram|heap/],
    ['login-loop', /login loop|sign.?in loop|auth loop|ios 18.*login|stuck on login/],
    ['bluetooth-audio', /bluetooth|audio crackle|crackling|sound cut|headset/],
    ['bsod-sleep', /bsod|sleep|wake|hibernate|blue screen|kernel panic/],
    ['battery-drain', /battery|drain|overheat|warm|thermal/],
    ['save-corruption', /save file|save corrupt|cloud save|lost progress/],
    ['extension-cpu', /extension host|plugin|cpu spike|high cpu|indexing/],
    ['overlay-crash', /overlay|hook|discord overlay|steam overlay/],
    ['black-screen', /black screen|flicker|displayport|monitor wake|hdr/],
    ['network-desync', /packet loss|desync|disconnect|timeout|websocket|rubberband/],
    ['wifi-drop', /wi-fi|wifi|network drop|dns/],
    ['wayland-ui', /wayland|scaling|blurry|dpi|display scaling/],
    ['ui-overlap', /overlap|clipped|scrollbar|dark mode|modal|blank pane/],
  ];

  for (const [token, pattern] of tokenMap) {
    if (pattern.test(text)) {
      return `${productId}:${releaseId}:${category}:${token}`;
    }
  }

  // Fallback token signature based on top meaningful words
  const stopWords = new Set([
    'after', 'update', 'updated', 'patch', 'version', 'with', 'from', 'that', 'this', 'when',
    'have', 'just', 'still', 'very', 'really', 'issue', 'problem', 'report', 'build', 'latest',
  ]);
  const words = text
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w))
    .slice(0, 2);

  return `${productId}:${releaseId}:${category}:${words.join('-') || 'general'}`;
}

/**
 * Classifies a feedback report using Gemini Interactions API when GEMINI_API_KEY is available,
 * transparently falling back to the deterministic local heuristic analyzer otherwise.
 */
export async function analyzeFeedbackReport(params: {
  productName: string;
  version: string;
  title: string;
  content: string;
  platform: string;
}): Promise<AnalysisResult> {
  const client = getGeminiClient();
  if (!client) {
    return analyzeFeedbackHeuristic(params.title, params.content);
  }

  try {
    const interaction = await client.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are TRACEN, a software update intelligence classifier. Classify the user post-update feedback strictly into the requested JSON schema. Keep rootCauseSummary under 24 words and suggestedClusterTitle under 10 words (empty string if no issue).',
      input: `Product: ${params.productName} (${params.version})\nPlatform: ${params.platform}\nTitle: ${params.title}\nReport: ${params.content}`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            sentiment: { type: 'string', enum: VALID_SENTIMENTS },
            issueCategory: { type: 'string', enum: VALID_CATEGORIES },
            severity: { type: 'string', enum: VALID_SEVERITIES },
            rootCauseSummary: { type: 'string' },
            suggestedClusterTitle: { type: 'string' },
          },
          required: [
            'sentiment',
            'issueCategory',
            'severity',
            'rootCauseSummary',
            'suggestedClusterTitle',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return analyzeFeedbackHeuristic(params.title, params.content, 'Empty AI response');
    }

    const parsed = JSON.parse(raw) as Partial<AnalysisResult>;
    const sentiment = VALID_SENTIMENTS.includes(parsed.sentiment as Sentiment)
      ? (parsed.sentiment as Sentiment)
      : 'neutral';
    const issueCategory = VALID_CATEGORIES.includes(parsed.issueCategory as IssueCategory)
      ? (parsed.issueCategory as IssueCategory)
      : 'none';
    const severity = VALID_SEVERITIES.includes(parsed.severity as Severity)
      ? (parsed.severity as Severity)
      : 'low';

    return {
      sentiment,
      issueCategory,
      severity,
      rootCauseSummary: String(parsed.rootCauseSummary || 'Classified via Gemini update analyzer.').slice(0, 240),
      suggestedClusterTitle:
        issueCategory === 'none'
          ? ''
          : String(parsed.suggestedClusterTitle || params.title).slice(0, 80),
      analysisEngine: 'gemini',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream AI request failed';
    return analyzeFeedbackHeuristic(params.title, params.content, message);
  }
}
