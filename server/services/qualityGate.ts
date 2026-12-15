import { Type } from '@google/genai';
import type { ExtractedDossier } from './dossierExtractor.ts';
import {
  countWords,
  type PersistedEmailDraft,
} from './emailDrafter.ts';
import { getGeminiClient } from './geminiClient.ts';
import { usageLedgerService } from './usageLedger.ts';

export const QA_PROMPT_VERSION = 'v1.0';
export const DEFAULT_STAGE3_MODEL =
  process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

export const SPAM_BUZZWORDS = [
  'synergy',
  'game-changer',
  'disruptive',
  'circle back',
  'touch base',
  'hope this finds you well',
  'revolutionary',
  'best-in-class',
] as const;

export interface Stage3TokenUsage {
  model: string;
  promptVersion: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  ledgerEntryId: string;
}

export interface EvaluateDraftParams {
  leadId: string;
  draft: PersistedEmailDraft;
  validSourceUrls: string[];
}

export interface EvaluateDraftResult {
  score: number;
  passed: boolean;
  notes: string;
  issues: string[];
  deterministicFailures: string[];
  wordCount: number;
  citationsValid: boolean;
  tokenUsage: Stage3TokenUsage;
  durationMs: number;
}

export interface VerifyAndRepairDraftParams {
  leadId: string;
  draft: PersistedEmailDraft;
  dossier: ExtractedDossier;
  senderValueProp: string;
  senderCta: string;
  validSourceUrls: string[];
}

export interface VerifyAndRepairDraftResult {
  draft: PersistedEmailDraft;
  wasRepaired: boolean;
  initialScore: number;
  finalScore: number;
  passed: boolean;
  totalQaTokens: number;
  totalQaCostUsd: number;
  totalDurationMs: number;
}

interface RawJudgeResponse {
  score?: unknown;
  passed?: unknown;
  notes?: unknown;
  issues?: unknown;
}

interface RawRepairResponse {
  subjectLine?: unknown;
  body?: unknown;
  citedUrls?: unknown;
}

const QA_JUDGE_SYSTEM_INSTRUCTION = `You are a strict, objective enterprise outbound email QA judge evaluating a first-touch B2B cold email draft.

GRADING RUBRIC (0 to 100):
- Citation Grounding & Honesty (35 pts): Claims about the target company must sound concrete and grounded in the cited URLs, with zero obvious fabrication or vague flattery.
- Specificity & Relevance (25 pts): Connects a real company signal or pain point directly to the sender's value proposition.
- Brevity & Natural Tone (25 pts): Crisp, peer-to-peer, human tone under 105 words; subject line is 3-6 natural words without clickbait or spam phrasing.
- Clear Low-Friction CTA (15 pts): Ends cleanly with an actionable, non-pushy call to action.

DECISION RULES:
1. Return "passed": true ONLY if score >= 75 AND there are no critical grounding, spam, buzzword, or length violations.
2. "notes" must be exactly 1 concise sentence summarizing what worked or what failed.
3. "issues" must be an array of concrete, actionable issues (return [] if passed cleanly).`;

const QA_JUDGE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    score: {
      type: Type.INTEGER,
      description: 'Overall quality score from 0 to 100.',
    },
    passed: {
      type: Type.BOOLEAN,
      description: 'Whether the email passes the enterprise QA gate.',
    },
    notes: {
      type: Type.STRING,
      description: '1 concise sentence explaining what worked or what failed.',
    },
    issues: {
      type: Type.ARRAY,
      description: 'Specific issues found in the draft (empty array if none).',
      items: {
        type: Type.STRING,
      },
    },
  },
  required: ['score', 'passed', 'notes', 'issues'],
};

const REPAIR_SYSTEM_INSTRUCTION = `You are an elite B2B outbound editor performing a single targeted self-healing rewrite of an email draft that failed QA.

NON-NEGOTIABLE REPAIR RULES:
1. Fix EVERY issue listed in QA_ISSUES and QA_NOTES while keeping the exact variant angle ("trigger_based", "problem_focused", or "ultra_short").
2. Keep the body strictly under 105 words (55-80 words for "ultra_short").
3. Subject line must be 3 to 6 natural words, lowercase or sentence case, zero clickbait or exclamation marks.
4. ZERO generic openers ("Hope this finds you well", "Just reaching out", "My name is...") and ZERO buzzwords ("synergy", "game-changer", "disruptive", "circle back", "touch base", "revolutionary", "best-in-class").
5. NEVER fabricate facts outside the VERIFIED RESEARCH DOSSIER.
6. "citedUrls" MUST contain at least 1 exact verbatim URL from VALID_SOURCE_URLS backing the claim in this rewritten email. Never invent or alter URLs.
7. Tie a verified signal directly to the sender value proposition and close naturally with the requested CTA.`;

const REPAIR_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    subjectLine: {
      type: Type.STRING,
      description: 'Repaired subject line (3-6 natural words, zero clickbait).',
    },
    body: {
      type: Type.STRING,
      description: 'Repaired email body strictly under 105 words with zero buzzwords.',
    },
    citedUrls: {
      type: Type.ARRAY,
      description: 'Exact verbatim URLs from VALID_SOURCE_URLS backing this email.',
      items: {
        type: Type.STRING,
      },
    },
  },
  required: ['subjectLine', 'body', 'citedUrls'],
};

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function buildCanonicalUrlLookup(validSourceUrls: string[]): {
  exactSet: Set<string>;
  normalizedMap: Map<string, string>;
} {
  const exactSet = new Set(validSourceUrls.filter(isSafeHttpUrl));
  const normalizedMap = new Map<string, string>();
  for (const url of exactSet) {
    normalizedMap.set(url.replace(/\/+$/, ''), url);
  }
  return { exactSet, normalizedMap };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function runDeterministicChecks(
  draft: PersistedEmailDraft,
  validSourceUrls: string[]
): {
  wordCount: number;
  citationsValid: boolean;
  failures: string[];
} {
  const failures: string[] = [];
  const wordCount = countWords(draft.body);

  if (wordCount === 0) {
    failures.push('Email body is empty.');
  } else if (wordCount > 120) {
    failures.push(`Word count is ${wordCount} words (exceeds strict 120-word limit).`);
  }

  const combinedText = `${draft.subjectLine}\n${draft.body}`;
  const matchedBuzzwords: string[] = [];
  for (const phrase of SPAM_BUZZWORDS) {
    const pattern = new RegExp(`\\b${escapeRegex(phrase)}\\b`, 'i');
    if (pattern.test(combinedText)) {
      matchedBuzzwords.push(phrase);
    }
  }
  if (matchedBuzzwords.length > 0) {
    failures.push(`Contains banned spam/buzzword phrasing: ${matchedBuzzwords.join(', ')}.`);
  }

  const { exactSet, normalizedMap } = buildCanonicalUrlLookup(validSourceUrls);
  let citationsValid = true;

  if (!Array.isArray(draft.citedUrls) || draft.citedUrls.length === 0) {
    citationsValid = false;
    failures.push('Missing source citations (must include at least 1 verified source URL).');
  } else {
    const invalidUrls: string[] = [];
    for (const url of draft.citedUrls) {
      if (typeof url !== 'string') {
        invalidUrls.push(String(url));
        continue;
      }
      const trimmed = url.trim();
      const matched = exactSet.has(trimmed) || normalizedMap.has(trimmed.replace(/\/+$/, ''));
      if (!matched) {
        invalidUrls.push(trimmed);
      }
    }
    if (invalidUrls.length > 0) {
      citationsValid = false;
      failures.push(
        `Contains unverified citation URL(s) not in crawled allowlist: ${invalidUrls.join(', ')}.`
      );
    }
  }

  return { wordCount, citationsValid, failures };
}

function isRetryableError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('fetch failed')
  );
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function supportsTemperatureConfig(model: string): boolean {
  return !model.startsWith('gemini-4-');
}

export async function evaluateDraft(
  params: EvaluateDraftParams
): Promise<EvaluateDraftResult> {
  const deterministic = runDeterministicChecks(params.draft, params.validSourceUrls);
  const ai = getGeminiClient();
  const model = DEFAULT_STAGE3_MODEL;
  const startedAt = Date.now();

  const prompt = [
    `VARIANT TYPE: ${params.draft.variantType}`,
    `TONE: ${params.draft.tone}`,
    `DETERMINISTIC WORD COUNT: ${deterministic.wordCount}`,
    `VALID_SOURCE_URLS:`,
    ...params.validSourceUrls.map((u, idx) => `${idx + 1}. ${u}`),
    ``,
    `DRAFT TO EVALUATE:`,
    `Subject: ${params.draft.subjectLine}`,
    `Body:`,
    params.draft.body,
    ``,
    `Cited URLs: ${
      params.draft.citedUrls.length > 0 ? params.draft.citedUrls.join(', ') : '(none)'
    }`,
  ].join('\n');

  let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: QA_JUDGE_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: QA_JUDGE_RESPONSE_SCHEMA,
          ...(supportsTemperatureConfig(model) ? { temperature: 0.0 } : {}),
        },
      });
      break;
    } catch (error) {
      lastError = error;
      if (attempt < 2 && isRetryableError(error)) {
        await sleep(500 * Math.pow(2, attempt));
        continue;
      }
      throw error;
    }
  }

  if (!response) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Gemini API did not return a response for Stage 3 QA evaluation.');
  }

  const durationMs = Date.now() - startedAt;
  const rawText = (response.text ?? '').trim();

  let parsed: RawJudgeResponse = {};
  try {
    parsed = rawText ? (JSON.parse(rawText) as RawJudgeResponse) : {};
  } catch {
    parsed = {
      score: 55,
      passed: false,
      notes: 'QA evaluator returned an unparseable response; flagged for review.',
      issues: ['Malformed QA judge response'],
    };
  }

  const rawScore = typeof parsed.score === 'number' && Number.isFinite(parsed.score)
    ? Math.round(parsed.score)
    : 70;
  let score = Math.min(100, Math.max(0, rawScore));
  let passed = typeof parsed.passed === 'boolean' ? parsed.passed : score >= 75;
  let notes =
    typeof parsed.notes === 'string' && parsed.notes.trim().length > 0
      ? parsed.notes.trim()
      : passed
      ? 'Draft meets grounding, brevity, and personalization criteria.'
      : 'Draft requires revisions to meet enterprise outbound standards.';

  const modelIssues = Array.isArray(parsed.issues)
    ? parsed.issues
        .filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
        .map((i) => i.trim())
    : [];

  // Deterministic Override: hard-enforce wordCount, buzzwords, and citation allowlist
  const mergedIssues = [...modelIssues];
  if (deterministic.failures.length > 0) {
    passed = false;
    score = Math.min(score, 60);
    for (const reason of deterministic.failures) {
      if (!mergedIssues.includes(reason)) {
        mergedIssues.push(reason);
      }
    }
    notes = deterministic.failures[0];
  } else if (score < 75) {
    passed = false;
  }

  const usageMeta = response.usageMetadata;
  const promptTokens = usageMeta?.promptTokenCount ?? 0;
  const completionTokens =
    (usageMeta?.candidatesTokenCount ?? 0) + (usageMeta?.thoughtsTokenCount ?? 0);

  const ledgerEntry = usageLedgerService.recordUsage({
    leadId: params.leadId,
    stage: 'stage3_qa',
    model,
    promptVersion: QA_PROMPT_VERSION,
    promptTokens,
    completionTokens,
    durationMs,
  });

  return {
    score,
    passed,
    notes,
    issues: mergedIssues,
    deterministicFailures: deterministic.failures,
    wordCount: deterministic.wordCount,
    citationsValid: deterministic.citationsValid,
    tokenUsage: {
      model,
      promptVersion: QA_PROMPT_VERSION,
      promptTokens: ledgerEntry.promptTokens,
      completionTokens: ledgerEntry.completionTokens,
      totalTokens: ledgerEntry.promptTokens + ledgerEntry.completionTokens,
      estimatedCostUsd: ledgerEntry.estimatedCostUsd,
      ledgerEntryId: ledgerEntry.id,
    },
    durationMs,
  };
}

async function repairDraftOnce(params: {
  leadId: string;
  draft: PersistedEmailDraft;
  qa: EvaluateDraftResult;
  dossier: ExtractedDossier;
  senderValueProp: string;
  senderCta: string;
  validSourceUrls: string[];
}): Promise<{
  repairedDraft: PersistedEmailDraft;
  tokenUsage: Stage3TokenUsage;
  durationMs: number;
}> {
  const ai = getGeminiClient();
  const model = DEFAULT_STAGE3_MODEL;
  const startedAt = Date.now();

  const signalsBlock =
    params.dossier.signals.length > 0
      ? params.dossier.signals
          .map(
            (sig, idx) =>
              `${idx + 1}. [${sig.signalType.toUpperCase()}] ${sig.title} — ${sig.detail} (Source: ${sig.sourceUrl})`
          )
          .join('\n')
      : 'Use the verified company summary and valid source URLs only.';

  const prompt = [
    `VARIANT TYPE: ${params.draft.variantType}`,
    `TONE: ${params.draft.tone}`,
    ...(params.draft.lengthMode === 'short'
      ? ['LENGTH CONSTRAINT: STRICT SHORT MODE (<75 words maximum).']
      : []),
    `SENDER VALUE PROPOSITION: ${params.senderValueProp}`,
    `REQUIRED CTA: ${params.senderCta}`,
    ``,
    `ORIGINAL DRAFT THAT FAILED QA (Score ${params.qa.score}/100):`,
    `Subject: ${params.draft.subjectLine}`,
    `Body:`,
    params.draft.body,
    ``,
    `QA_NOTES: ${params.qa.notes}`,
    `QA_ISSUES:`,
    ...(params.qa.issues.length > 0
      ? params.qa.issues.map((i, idx) => `${idx + 1}. ${i}`)
      : ['1. Improve specificity, grounding, and brevity under 105 words.']),
    ``,
    `VERIFIED RESEARCH DOSSIER:`,
    `Company Summary: ${params.dossier.companySummary}`,
    `Signals:`,
    signalsBlock,
    ``,
    `VALID_SOURCE_URLS (citedUrls MUST only use exact verbatim strings from here):`,
    ...params.validSourceUrls.map((u, idx) => `${idx + 1}. ${u}`),
  ].join('\n');

  let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: REPAIR_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: REPAIR_RESPONSE_SCHEMA,
        },
      });
      break;
    } catch (error) {
      lastError = error;
      if (attempt < 2 && isRetryableError(error)) {
        await sleep(500 * Math.pow(2, attempt));
        continue;
      }
      throw error;
    }
  }

  if (!response) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Gemini API did not return a response for Stage 3 repair.');
  }

  const durationMs = Date.now() - startedAt;
  const rawText = (response.text ?? '').trim();

  let parsed: RawRepairResponse = {};
  try {
    parsed = rawText ? (JSON.parse(rawText) as RawRepairResponse) : {};
  } catch {
    parsed = {};
  }

  const { exactSet, normalizedMap } = buildCanonicalUrlLookup(params.validSourceUrls);
  const repairedCitedUrls: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(parsed.citedUrls)) {
    for (const candidate of parsed.citedUrls) {
      if (typeof candidate !== 'string') continue;
      const trimmed = candidate.trim();
      const canonical = exactSet.has(trimmed)
        ? trimmed
        : normalizedMap.get(trimmed.replace(/\/+$/, '')) ?? null;
      if (canonical && !seen.has(canonical)) {
        seen.add(canonical);
        repairedCitedUrls.push(canonical);
      }
    }
  }

  // Fallback to verified dossier signal URL if repair forgot citedUrls despite valid dossier
  if (repairedCitedUrls.length === 0) {
    const fallbackUrl =
      params.dossier.signals.find((s) => exactSet.has(s.sourceUrl))?.sourceUrl ??
      params.validSourceUrls.find(isSafeHttpUrl);
    if (fallbackUrl) {
      repairedCitedUrls.push(fallbackUrl);
    }
  }

  const nextSubject =
    typeof parsed.subjectLine === 'string' && parsed.subjectLine.trim().length > 0
      ? parsed.subjectLine.trim()
      : params.draft.subjectLine;
  const nextBody =
    typeof parsed.body === 'string' && parsed.body.trim().length > 0
      ? parsed.body.trim()
      : params.draft.body;

  const usageMeta = response.usageMetadata;
  const promptTokens = usageMeta?.promptTokenCount ?? 0;
  const completionTokens =
    (usageMeta?.candidatesTokenCount ?? 0) + (usageMeta?.thoughtsTokenCount ?? 0);

  const ledgerEntry = usageLedgerService.recordUsage({
    leadId: params.leadId,
    stage: 'stage3_repair',
    model,
    promptVersion: QA_PROMPT_VERSION,
    promptTokens,
    completionTokens,
    durationMs,
  });

  const repairedDraft: PersistedEmailDraft = {
    ...params.draft,
    subjectLine: nextSubject,
    body: nextBody,
    citedUrls: repairedCitedUrls,
    wordCount: countWords(nextBody),
  };

  return {
    repairedDraft,
    tokenUsage: {
      model,
      promptVersion: QA_PROMPT_VERSION,
      promptTokens: ledgerEntry.promptTokens,
      completionTokens: ledgerEntry.completionTokens,
      totalTokens: ledgerEntry.promptTokens + ledgerEntry.completionTokens,
      estimatedCostUsd: ledgerEntry.estimatedCostUsd,
      ledgerEntryId: ledgerEntry.id,
    },
    durationMs,
  };
}

export async function verifyAndRepairDraft(
  params: VerifyAndRepairDraftParams
): Promise<VerifyAndRepairDraftResult> {
  const startedAt = Date.now();
  const initialQa = await evaluateDraft({
    leadId: params.leadId,
    draft: params.draft,
    validSourceUrls: params.validSourceUrls,
  });

  const initialScore = initialQa.score;

  if (initialQa.passed) {
    const enrichedDraft: PersistedEmailDraft = {
      ...params.draft,
      wordCount: initialQa.wordCount,
      qualityScore: initialQa.score,
      initialQualityScore: initialScore,
      qualityPassed: true,
      qualityNotes: initialQa.notes,
      qualityIssues: initialQa.issues,
      wasRepaired: false,
    };

    return {
      draft: enrichedDraft,
      wasRepaired: false,
      initialScore,
      finalScore: initialQa.score,
      passed: true,
      totalQaTokens: initialQa.tokenUsage.totalTokens,
      totalQaCostUsd: initialQa.tokenUsage.estimatedCostUsd,
      totalDurationMs: Date.now() - startedAt,
    };
  }

  // Max 1 automated self-healing repair pass
  const repairResult = await repairDraftOnce({
    leadId: params.leadId,
    draft: params.draft,
    qa: initialQa,
    dossier: params.dossier,
    senderValueProp: params.senderValueProp,
    senderCta: params.senderCta,
    validSourceUrls: params.validSourceUrls,
  });

  const finalQa = await evaluateDraft({
    leadId: params.leadId,
    draft: repairResult.repairedDraft,
    validSourceUrls: params.validSourceUrls,
  });

  const enrichedRepairedDraft: PersistedEmailDraft = {
    ...repairResult.repairedDraft,
    wordCount: finalQa.wordCount,
    qualityScore: finalQa.score,
    initialQualityScore: initialScore,
    qualityPassed: finalQa.passed,
    qualityNotes: finalQa.notes,
    qualityIssues: finalQa.issues,
    wasRepaired: true,
  };

  const totalQaTokens =
    initialQa.tokenUsage.totalTokens +
    repairResult.tokenUsage.totalTokens +
    finalQa.tokenUsage.totalTokens;
  const totalQaCostUsd = Number(
    (
      initialQa.tokenUsage.estimatedCostUsd +
      repairResult.tokenUsage.estimatedCostUsd +
      finalQa.tokenUsage.estimatedCostUsd
    ).toFixed(6)
  );

  return {
    draft: enrichedRepairedDraft,
    wasRepaired: true,
    initialScore,
    finalScore: finalQa.score,
    passed: finalQa.passed,
    totalQaTokens,
    totalQaCostUsd,
    totalDurationMs: Date.now() - startedAt,
  };
}
