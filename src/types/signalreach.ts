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

export type ToastVariant = 'info' | 'success' | 'warning';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}
