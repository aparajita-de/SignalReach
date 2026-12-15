export type NavViewId =
  | 'research-workspace'
  | 'bulk-csv-queue'
  | 'sender-profiles'
  | 'analytics-costs'
  | 'prompt-evals';

export type SignalCategory =
  | 'funding'
  | 'hiring'
  | 'product_launch'
  | 'leadership'
  | 'tech_stack'
  | 'press'
  | 'customer_win';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type QACheckStatus = 'pass' | 'warn' | 'fail' | 'pending';

export type AuthMode = 'firebase' | 'demo';

export interface AppUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  mode: AuthMode;
}

/**
 * Validation constants synchronized verbatim with firebase-blueprint.json
 * and firestore.rules.
 */
export const PROFILE_CONSTRAINTS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  idMaxLength: 128,
  profileNameMinLength: 1,
  profileNameMaxLength: 120,
  companyNameMinLength: 1,
  companyNameMaxLength: 120,
  targetPersonaMinLength: 1,
  targetPersonaMaxLength: 160,
  valuePropositionMinLength: 10,
  valuePropositionMaxLength: 1500,
  caseStudyProofMaxLength: 800,
  defaultCtaMinLength: 1,
  defaultCtaMaxLength: 240,
} as const;

export interface SenderProfile {
  id: string;
  userId: string;
  profileName: string;
  companyName: string;
  targetPersona: string;
  valueProposition: string;
  caseStudyProof: string;
  defaultCta: string;
  isDefault: boolean;
  createdAt?: string;
  updatedAt: string;
}

export interface SenderProfileDraft {
  profileName: string;
  companyName: string;
  targetPersona: string;
  valueProposition: string;
  caseStudyProof: string;
  defaultCta: string;
  isDefault: boolean;
}

export interface LeadInput {
  fullName: string;
  roleTitle: string;
  companyName: string;
  companyDomain: string;
  valueProposition: string;
  preferredCta: string;
  senderProfileId?: string;
}

export interface SignalItem {
  id: string;
  category: SignalCategory;
  headline: string;
  summary: string;
  sourceUrl: string;
  sourceTitle: string;
  publishedAt?: string;
  confidence: ConfidenceLevel;
  relevanceScore: number;
}

export interface ResearchDossier {
  id: string;
  lead: LeadInput;
  companySummary: string;
  signals: SignalItem[];
  inferredPainPoints: string[];
  recommendedAngles: string[];
  verifiedSources: Array<{
    title: string;
    url: string;
    domain: string;
    retrievedAt: string;
  }>;
  cacheHit: boolean;
  latencyMs: number;
  generatedAt: string;
}

export interface QACheckItem {
  id: string;
  label: string;
  status: QACheckStatus;
  detail: string;
}

export interface EmailDraft {
  id: string;
  variantLabel: string;
  angle: string;
  subjectLine: string;
  previewText: string;
  body: string;
  wordCount: number;
  citedSignalIds: string[];
  qaPassed: boolean;
  qaScore: number;
  qaChecks: QACheckItem[];
}

export interface BenchmarkMetrics {
  totalRuns: number;
  cacheHitRate: number;
  qaPassRate: number;
  avgLatencySeconds: number;
  avgCostUsd: number;
  totalTokensUsed: number;
  lastUpdatedAt?: string;
}

export interface CacheMetrics {
  totalRequests: number;
  cacheHits: number;
  cacheMisses: number;
  cacheHitRatePct: number;
}

export interface CrawlPageSummary {
  url: string;
  path: string;
  charCount: number;
  preview: string;
  content: string;
}

export interface CrawlData {
  domain: string;
  cacheHit: boolean;
  cachedAt: string;
  sourceUrls: string[];
  pageSummaries: CrawlPageSummary[];
  durationMs: number;
  correlationId?: string;
  idempotentReplay?: boolean;
}

export type Stage1SignalType =
  | 'hiring'
  | 'product_launch'
  | 'positioning'
  | 'pricing'
  | 'expansion'
  | 'news';

export interface Stage1Signal {
  title: string;
  detail: string;
  signalType: Stage1SignalType;
  sourceUrl: string;
}

export interface Stage1Dossier {
  companySummary: string;
  signals: Stage1Signal[];
  inferredPainPoints: string[];
  techStack: string[];
  confidenceScore: number;
}

export interface Stage1TokenUsage {
  model: string;
  promptVersion: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  ledgerEntryId: string;
}

export interface DossierRunResult {
  leadId: string;
  domain: string;
  cacheHit: boolean;
  cachedAt: string;
  crawlDurationMs: number;
  llmDurationMs: number;
  tokenUsage: Stage1TokenUsage;
  dossier: Stage1Dossier;
  sourceUrls: string[];
  pageSummaries: CrawlPageSummary[];
  droppedUngroundedSignals?: number;
  correlationId?: string;
}

export interface UsageMetricsSummary {
  totalCalls: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalTokens: number;
  totalCostUsd: number;
  uniqueLeads: number;
  avgCostPerLeadUsd: number;
  avgDurationMs: number;
  byStage: Record<
    string,
    {
      calls: number;
      tokens: number;
      costUsd: number;
    }
  >;
}

export type EmailVariantType = 'trigger_based' | 'problem_focused' | 'ultra_short';

export type EmailTone = 'Direct' | 'Consultative' | 'Casual' | 'Executive' | 'Warm';

export type EmailLengthMode = 'short' | 'standard';

export interface Stage2EmailDraft {
  id: string;
  variantType: EmailVariantType;
  subjectLine: string;
  body: string;
  citedUrls: string[];
  wordCount: number;
  tone: EmailTone;
  lengthMode?: EmailLengthMode;
  promptVersion: string;
  focusSignal?: string;
  qualityScore?: number;
  initialQualityScore?: number;
  qualityPassed?: boolean;
  qualityNotes?: string;
  qualityIssues?: string[];
  wasRepaired?: boolean;
  createdAt: string;
}

export interface Stage2TokenUsage {
  model: string;
  promptVersion: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  ledgerEntryId: string;
}

export interface DraftsRunResult {
  leadId: string;
  drafts: Stage2EmailDraft[];
  tokenUsage: Stage2TokenUsage;
  qaSummary?: {
    passedCount: number;
    repairedCount: number;
    qaCostUsd: number;
    qaDurationMs: number;
  };
  durationMs: number;
  regeneratedFromCache?: boolean;
  correlationId?: string;
}

export interface QaMetricsSummary {
  totalDrafts: number;
  firstPassRatePct: number;
  finalPassRatePct: number;
  repairedCount: number;
  avgQualityScore: number;
}

export type PipelineJobStatus = 'queued' | 'running' | 'ready' | 'failed';

export type PipelineStepName =
  | 'queued'
  | 'cache'
  | 'scrape'
  | 'dossier'
  | 'drafting'
  | 'qa'
  | 'ready'
  | 'failed';

export interface JobStreamEvent {
  jobId: string;
  leadId: string;
  correlationId?: string;
  status: PipelineJobStatus;
  attempt: number;
  maxAttempts: number;
  step: PipelineStepName;
  message: string;
  timestamp: string;
  latencyMs?: number;
  error?: string;
}

export interface LatencyMetricsSummary {
  totalCompletedJobs: number;
  avgLatencySec: number;
  p95LatencySec: number;
  dlqCount: number;
}

export interface PersistedLeadResponse {
  leadId: string;
  fullName: string;
  role: string;
  companyName: string;
  domain: string;
  senderValueProp?: string;
  senderCta?: string;
  cacheHit: boolean;
  cachedAt: string;
  crawlDurationMs: number;
  llmDurationMs: number;
  draftDurationMs: number;
  latencyMs: number;
  dossier: Stage1Dossier;
  drafts: Stage2EmailDraft[];
  tokenUsage: Stage1TokenUsage;
  draftTokenUsage?: Stage2TokenUsage;
  qaSummary?: {
    passedCount: number;
    repairedCount: number;
    qaCostUsd: number;
    qaDurationMs: number;
  };
  sourceUrls: string[];
  pageSummaries: CrawlPageSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface LeadHistorySummary {
  id: string;
  fullName: string;
  role: string;
  companyName: string;
  companyDomain: string;
  status: 'ready' | 'dossier_only';
  cacheHit: boolean;
  latencyMs: number;
  confidenceScore: number;
  avgQualityScore: number | null;
  createdAt: string;
}

export type ToastVariant = 'info' | 'success' | 'warning';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}
