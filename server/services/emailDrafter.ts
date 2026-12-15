import crypto from 'node:crypto';
import { Type } from '@google/genai';
import type { ExtractedDossier } from './dossierExtractor.ts';
import { getGeminiClient } from './geminiClient.ts';
import { usageLedgerService } from './usageLedger.ts';

export const DRAFT_PROMPT_VERSION = 'v1.0';
export const DEFAULT_STAGE2_MODEL =
  process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

export type EmailVariantType = 'trigger_based' | 'problem_focused' | 'ultra_short';

export type EmailTone = 'Direct' | 'Consultative' | 'Casual' | 'Executive' | 'Warm';

export const ALLOWED_EMAIL_TONES: readonly EmailTone[] = [
  'Direct',
  'Consultative',
  'Casual',
  'Executive',
  'Warm',
];

export type EmailLengthMode = 'short' | 'standard';

export const ALLOWED_LENGTH_MODES: readonly EmailLengthMode[] = ['short', 'standard'];

const VARIANT_ORDER: readonly EmailVariantType[] = [
  'trigger_based',
  'problem_focused',
  'ultra_short',
];

const VALID_VARIANT_TYPES = new Set<EmailVariantType>(VARIANT_ORDER);

export interface PersistedEmailDraft {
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

export interface DraftEmailVariantsParams {
  leadId: string;
  fullName: string;
  role: string;
  companyName: string;
  senderValueProp: string;
  senderCta: string;
  dossier: ExtractedDossier;
  validSourceUrls: string[];
  tone?: EmailTone;
  focusSignal?: string;
  lengthMode?: EmailLengthMode;
  ledgerStage?: 'stage2_drafting' | 'stage2_regenerate';
}

export interface DraftEmailVariantsResult {
  drafts: PersistedEmailDraft[];
  tokenUsage: Stage2TokenUsage;
  durationMs: number;
}

interface RawVariantOutput {
  variantType?: string;
  subjectLine?: string;
  body?: string;
  citedUrls?: unknown;
}

interface RawDraftsResponse {
  variants?: RawVariantOutput[];
}

const STAGE2_SYSTEM_INSTRUCTION = `You are an elite B2B enterprise outbound copywriter crafting hyper-relevant, citation-grounded first-touch cold emails.

NON-NEGOTIABLE GROUNDING & QUALITY RULES:
1. Return EXACTLY 3 distinct email variants in the "variants" array, one for each variantType: "trigger_based", "problem_focused", and "ultra_short".
2. NEVER fabricate, exaggerate, or infer any company fact, metric, funding round, customer name, headcount, or technology outside the provided VERIFIED RESEARCH DOSSIER.
3. NEVER cite any URL that is not an exact verbatim string from VALID_SOURCE_URLS. Every variant's "citedUrls" array MUST contain at least 1 exact URL from VALID_SOURCE_URLS that backs the claim made in that email.
4. Subject Line ("subjectLine"): 3 to 6 words, natural lowercase or sentence case, zero clickbait, zero exclamation marks, zero emojis, zero fake "Re:" prefixes.
5. Email Body ("body"):
   - MUST be strictly under 105 words (aim for 70-95 words for "trigger_based" and "problem_focused", and 55-75 words for "ultra_short").
   - ZERO generic openers (strictly forbid "Hope this finds you well", "I hope you're doing well", "Hope your week is going well", "Just reaching out", "My name is...", "I wanted to touch base").
   - ZERO corporate buzzwords or fluff (strictly forbid "synergy", "game-changer", "game changer", "revolutionize", "disruptive", "cutting-edge", "world-class", "leverage", "circle back", "low-hanging fruit", "delve").
   - Tie 1 concrete verified dossier signal directly to the sender's value proposition in plain, peer-to-peer language tailored to the prospect's role.
   - End cleanly with the requested sender CTA (naturally phrased).
   - Do not include placeholders like [Your Name] or [Company]; sign off simply or end cleanly at the CTA.
6. Variant Distinctions:
   - "trigger_based": Open immediately with a specific verified signal from the dossier and connect why it makes the sender's value prop timely right now.
   - "problem_focused": Lead with a sharp, role-specific operational pain point inferred from the dossier signals and show how the sender's value prop removes that friction.
   - "ultra_short": Crisp 55-75 word executive note with one tight observation from the dossier, one concrete sentence of value, and the CTA.
7. If a FOCUS_SIGNAL is provided in the prompt, anchor the opening observation of all three variants around that specific verified signal and include its exact source URL in citedUrls.`;

const DRAFTS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    variants: {
      type: Type.ARRAY,
      description: 'Exactly 3 personalized first-touch email variants.',
      items: {
        type: Type.OBJECT,
        properties: {
          variantType: {
            type: Type.STRING,
            enum: ['trigger_based', 'problem_focused', 'ultra_short'],
            description: 'The structural outreach angle for this email variant.',
          },
          subjectLine: {
            type: Type.STRING,
            description: '3 to 6 words, natural lowercase or sentence case, zero clickbait.',
          },
          body: {
            type: Type.STRING,
            description:
              'Complete email body under 105 words tying a verified dossier signal to the value prop and ending with the CTA.',
          },
          citedUrls: {
            type: Type.ARRAY,
            description: 'Exact verbatim URLs from VALID_SOURCE_URLS backing the claims.',
            items: {
              type: Type.STRING,
            },
          },
        },
        required: ['variantType', 'subjectLine', 'body', 'citedUrls'],
      },
    },
  },
  required: ['variants'],
};

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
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

function buildDraftingUserPrompt(
  params: DraftEmailVariantsParams,
  tone: EmailTone,
  lengthMode: EmailLengthMode
): string {
  const urlList = params.validSourceUrls.map((u, idx) => `${idx + 1}. ${u}`).join('\n');

  const signalsBlock =
    params.dossier.signals.length > 0
      ? params.dossier.signals
          .map(
            (sig, idx) =>
              `${idx + 1}. [${sig.signalType.toUpperCase()}] ${sig.title}\n   Detail: ${sig.detail}\n   Source URL: ${sig.sourceUrl}`
          )
          .join('\n')
      : 'None extracted; rely strictly on the verified company summary and valid source URLs.';

  const painPointsBlock =
    params.dossier.inferredPainPoints.length > 0
      ? params.dossier.inferredPainPoints.map((p, idx) => `${idx + 1}. ${p}`).join('\n')
      : 'Infer conservatively from the prospect role and company summary.';

  const techBlock =
    params.dossier.techStack.length > 0 ? params.dossier.techStack.join(', ') : 'None explicitly detected';

  const lengthGuidance =
    lengthMode === 'short'
      ? 'SHORT (<75 words STRICT MAXIMUM for EVERY variant; aim for 45-70 words per email, crisp and scannable).'
      : 'STANDARD (<105 words max; aim for 70-95 words for trigger_based and problem_focused, and 55-75 words for ultra_short).';

  const lines = [
    `PROSPECT:`,
    `- Full Name: ${params.fullName}`,
    `- Role / Title: ${params.role}`,
    `- Company: ${params.companyName}`,
    ``,
    `SENDER OFFERING, TONE & LENGTH:`,
    `- Desired Tone: ${tone}`,
    `- Length Mode: ${lengthGuidance}`,
    `- Value Proposition: ${params.senderValueProp}`,
    `- Required Closing CTA: ${params.senderCta}`,
  ];

  if (params.focusSignal && params.focusSignal.trim()) {
    lines.push(
      ``,
      `FOCUS_SIGNAL (MANDATORY ANCHOR):`,
      `Anchor the opening observation around this specific signal: ${params.focusSignal.trim()}`
    );
  }

  lines.push(
    ``,
    `VERIFIED RESEARCH DOSSIER (ONLY SOURCE OF COMPANY FACTS):`,
    `Company Summary: ${params.dossier.companySummary}`,
    ``,
    `Verified Buying Signals:`,
    signalsBlock,
    ``,
    `Inferred Role Pain Points:`,
    painPointsBlock,
    ``,
    `Detected Tech Stack: ${techBlock}`,
    ``,
    `VALID_SOURCE_URLS (citedUrls MUST only contain exact verbatim strings from this list):`,
    urlList
  );

  return lines.join('\n');
}

function sanitizeAndNormalizeDrafts(
  rawVariants: RawVariantOutput[],
  validSourceUrls: string[],
  tone: EmailTone,
  lengthMode: EmailLengthMode,
  focusSignal?: string
): PersistedEmailDraft[] {
  const exactUrlSet = new Set(validSourceUrls.filter(isSafeHttpUrl));
  const normalizedUrlMap = new Map<string, string>();
  for (const url of exactUrlSet) {
    normalizedUrlMap.set(url.replace(/\/+$/, ''), url);
  }

  const byType = new Map<EmailVariantType, PersistedEmailDraft>();
  const nowIso = new Date().toISOString();

  for (const raw of rawVariants) {
    if (!raw || typeof raw !== 'object') continue;

    const variantType = raw.variantType as EmailVariantType;
    if (!VALID_VARIANT_TYPES.has(variantType) || byType.has(variantType)) {
      continue;
    }

    const subjectLine = typeof raw.subjectLine === 'string' ? raw.subjectLine.trim() : '';
    const body = typeof raw.body === 'string' ? raw.body.trim() : '';
    if (!subjectLine || !body) continue;

    const verifiedCitedUrls: string[] = [];
    const seenUrls = new Set<string>();

    if (Array.isArray(raw.citedUrls)) {
      for (const candidate of raw.citedUrls) {
        if (typeof candidate !== 'string') continue;
        const trimmed = candidate.trim();
        let canonical: string | null = null;
        if (exactUrlSet.has(trimmed)) {
          canonical = trimmed;
        } else {
          const matched = normalizedUrlMap.get(trimmed.replace(/\/+$/, ''));
          if (matched) canonical = matched;
        }
        if (canonical && !seenUrls.has(canonical)) {
          seenUrls.add(canonical);
          verifiedCitedUrls.push(canonical);
        }
      }
    }

    byType.set(variantType, {
      id: `drf_${crypto.randomUUID().slice(0, 12)}`,
      variantType,
      subjectLine,
      body,
      citedUrls: verifiedCitedUrls,
      wordCount: countWords(body),
      tone,
      lengthMode,
      promptVersion: DRAFT_PROMPT_VERSION,
      ...(focusSignal?.trim() ? { focusSignal: focusSignal.trim() } : {}),
      createdAt: nowIso,
    });
  }

  const ordered: PersistedEmailDraft[] = [];
  for (const variantType of VARIANT_ORDER) {
    const found = byType.get(variantType);
    if (found) {
      ordered.push(found);
    }
  }

  return ordered;
}

export async function draftEmailVariants(
  params: DraftEmailVariantsParams
): Promise<DraftEmailVariantsResult> {
  const ai = getGeminiClient();
  const model = DEFAULT_STAGE2_MODEL;
  const tone: EmailTone =
    params.tone && ALLOWED_EMAIL_TONES.includes(params.tone) ? params.tone : 'Direct';
  const lengthMode: EmailLengthMode =
    params.lengthMode && ALLOWED_LENGTH_MODES.includes(params.lengthMode)
      ? params.lengthMode
      : 'standard';

  const contents = buildDraftingUserPrompt(params, tone, lengthMode);
  const startedAt = Date.now();

  let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: STAGE2_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: DRAFTS_RESPONSE_SCHEMA,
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
      : new Error('Gemini API did not return a response for Stage 2 drafting.');
  }

  const durationMs = Date.now() - startedAt;
  const rawText = (response.text ?? '').trim();

  if (!rawText) {
    throw new Error('Gemini returned an empty response for Stage 2 email drafting.');
  }

  let parsedRaw: RawDraftsResponse;
  try {
    parsedRaw = JSON.parse(rawText) as RawDraftsResponse;
  } catch {
    throw new Error('Gemini returned malformed JSON that did not match the email drafts schema.');
  }

  const rawVariants = Array.isArray(parsedRaw.variants) ? parsedRaw.variants : [];
  const drafts = sanitizeAndNormalizeDrafts(
    rawVariants,
    params.validSourceUrls,
    tone,
    lengthMode,
    params.focusSignal
  );

  if (drafts.length === 0) {
    throw new Error('Stage 2 model did not produce valid email variants.');
  }

  const usageMeta = response.usageMetadata;
  const promptTokens = usageMeta?.promptTokenCount ?? 0;
  const completionTokens =
    (usageMeta?.candidatesTokenCount ?? 0) + (usageMeta?.thoughtsTokenCount ?? 0);

  const ledgerEntry = usageLedgerService.recordUsage({
    leadId: params.leadId,
    stage: params.ledgerStage ?? 'stage2_drafting',
    model,
    promptVersion: DRAFT_PROMPT_VERSION,
    promptTokens,
    completionTokens,
    durationMs,
  });

  return {
    drafts,
    tokenUsage: {
      model,
      promptVersion: DRAFT_PROMPT_VERSION,
      promptTokens: ledgerEntry.promptTokens,
      completionTokens: ledgerEntry.completionTokens,
      totalTokens: ledgerEntry.promptTokens + ledgerEntry.completionTokens,
      estimatedCostUsd: ledgerEntry.estimatedCostUsd,
      ledgerEntryId: ledgerEntry.id,
    },
    durationMs,
  };
}
