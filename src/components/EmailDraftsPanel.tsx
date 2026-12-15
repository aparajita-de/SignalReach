import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Link2,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import type { DomainValidationFailure } from '../services/apiClient';
import type {
  DossierRunResult,
  DraftsRunResult,
  EmailLengthMode,
  EmailTone,
  EmailVariantType,
  Stage2EmailDraft,
} from '../types/signalreach';

interface EmailDraftsPanelProps {
  dossierResult: DossierRunResult | null;
  draftsResult: DraftsRunResult | null;
  isExtractingDossier: boolean;
  isDrafting: boolean;
  isRegenerating: boolean;
  lastRegenDurationMs: number | null;
  draftError: DomainValidationFailure | null;
  tone: EmailTone;
  lengthMode: EmailLengthMode;
  focusSignal: string | null;
  highlightedSourceUrl: string | null;
  onChangeTone: (tone: EmailTone) => void;
  onChangeLengthMode: (mode: EmailLengthMode) => void;
  onClearFocusSignal: () => void;
  onRegenerateDrafts: (
    nextTone?: EmailTone,
    nextFocusSignal?: string | null,
    nextLengthMode?: EmailLengthMode
  ) => void;
  onHoverSourceUrl: (url: string | null) => void;
  onClickSourceUrl: (url: string) => void;
}

interface VariantTabConfig {
  id: EmailVariantType;
  label: string;
  subtitle: string;
}

const VARIANT_TABS: VariantTabConfig[] = [
  {
    id: 'trigger_based',
    label: 'Trigger-Based',
    subtitle: 'Opens with a verified buying signal & source citation',
  },
  {
    id: 'problem_focused',
    label: 'Problem-Focused',
    subtitle: 'Leads with a role-specific pain hypothesis & proof point',
  },
  {
    id: 'ultra_short',
    label: 'Ultra-Short',
    subtitle: 'Crisp executive note with one tight observation & CTA',
  },
];

const TONE_OPTIONS: EmailTone[] = ['Direct', 'Consultative', 'Casual'];

const LENGTH_OPTIONS: Array<{ id: EmailLengthMode; label: string }> = [
  { id: 'short', label: 'Short <75w' },
  { id: 'standard', label: 'Standard <105w' },
];

function normalizeUrlForMatch(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return raw.trim().replace(/\/+$/, '').toLowerCase();
  }
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatSourceLabel(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    const combined = `${parsed.hostname.replace(/^www\./, '')}${cleanPath}`;
    return combined.length > 34 ? `${combined.slice(0, 31)}...` : combined;
  } catch {
    return rawUrl;
  }
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function formatCostUsd(costUsd: number): string {
  if (costUsd === 0) return '$0.0000';
  if (costUsd < 0.01) return `$${costUsd.toFixed(4)}`;
  return `$${costUsd.toFixed(3)}`;
}

function buildGmailComposeUrl(subject: string, body: string): string {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    su: subject,
    body,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export function EmailDraftsPanel({
  dossierResult,
  draftsResult,
  isExtractingDossier,
  isDrafting,
  isRegenerating,
  lastRegenDurationMs,
  draftError,
  tone,
  lengthMode,
  focusSignal,
  highlightedSourceUrl,
  onChangeTone,
  onChangeLengthMode,
  onClearFocusSignal,
  onRegenerateDrafts,
  onHoverSourceUrl,
  onClickSourceUrl,
}: EmailDraftsPanelProps) {
  const { showToast } = useToast();
  const [selectedVariantId, setSelectedVariantId] = useState<EmailVariantType>('trigger_based');
  const [editedSubjects, setEditedSubjects] = useState<Record<EmailVariantType, string>>({
    trigger_based: '',
    problem_focused: '',
    ultra_short: '',
  });
  const [editedBodies, setEditedBodies] = useState<Record<EmailVariantType, string>>({
    trigger_based: '',
    problem_focused: '',
    ultra_short: '',
  });
  const [copied, setCopied] = useState(false);

  // Sync editable state whenever new Stage 2+3 drafts arrive
  useEffect(() => {
    if (!draftsResult || draftsResult.drafts.length === 0) {
      setEditedSubjects({ trigger_based: '', problem_focused: '', ultra_short: '' });
      setEditedBodies({ trigger_based: '', problem_focused: '', ultra_short: '' });
      return;
    }

    const nextSubjects: Record<EmailVariantType, string> = {
      trigger_based: '',
      problem_focused: '',
      ultra_short: '',
    };
    const nextBodies: Record<EmailVariantType, string> = {
      trigger_based: '',
      problem_focused: '',
      ultra_short: '',
    };

    for (const draft of draftsResult.drafts) {
      nextSubjects[draft.variantType] = draft.subjectLine;
      nextBodies[draft.variantType] = draft.body;
    }

    setEditedSubjects(nextSubjects);
    setEditedBodies(nextBodies);

    if (!draftsResult.drafts.some((d) => d.variantType === selectedVariantId)) {
      setSelectedVariantId(draftsResult.drafts[0].variantType);
    }
  }, [draftsResult]);

  const activeTabConfig =
    VARIANT_TABS.find((t) => t.id === selectedVariantId) ?? VARIANT_TABS[0];

  const activeDraft: Stage2EmailDraft | null =
    draftsResult?.drafts.find((d) => d.variantType === selectedVariantId) ??
    draftsResult?.drafts[0] ??
    null;

  const currentSubject = editedSubjects[selectedVariantId] ?? activeDraft?.subjectLine ?? '';
  const currentBody = editedBodies[selectedVariantId] ?? activeDraft?.body ?? '';
  const liveWordCount = countWords(currentBody);
  const isOverWordLimit = liveWordCount > 120;
  const safeCitedUrls = (activeDraft?.citedUrls ?? []).filter(isSafeHttpUrl);

  const qaScore = activeDraft?.qualityScore ?? null;
  const initialQaScore = activeDraft?.initialQualityScore ?? qaScore;
  const qaPassed = activeDraft?.qualityPassed ?? true;
  const qaNotes = activeDraft?.qualityNotes ?? '';
  const qaIssues = activeDraft?.qualityIssues ?? [];
  const wasRepaired = activeDraft?.wasRepaired === true;

  const totalDraftAndQaCost =
    (draftsResult?.tokenUsage.estimatedCostUsd ?? 0) +
    (draftsResult?.qaSummary?.qaCostUsd ?? 0);

  const handleCopyDraft = async () => {
    if (!currentBody.trim() && !currentSubject.trim()) return;
    const fullText = `Subject: ${currentSubject}\n\n${currentBody}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      showToast({
        title: `${activeTabConfig.label} draft copied`,
        description: 'Subject line and email body copied to your clipboard.',
        variant: 'success',
      });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast({
        title: 'Clipboard unavailable',
        description: 'Select the text in the editor to copy manually.',
        variant: 'warning',
      });
    }
  };

  const handleToneSelect = (nextTone: EmailTone) => {
    if (nextTone === tone) return;
    onChangeTone(nextTone);
    if (dossierResult && !isDrafting && !isRegenerating && !isExtractingDossier) {
      onRegenerateDrafts(nextTone, focusSignal, lengthMode);
    }
  };

  const handleLengthSelect = (nextLength: EmailLengthMode) => {
    if (nextLength === lengthMode) return;
    onChangeLengthMode(nextLength);
    if (dossierResult && !isDrafting && !isRegenerating && !isExtractingDossier) {
      onRegenerateDrafts(tone, focusSignal, nextLength);
    }
  };

  const hasDrafts = Boolean(draftsResult && draftsResult.drafts.length > 0);
  // Only show full skeleton when running full pipeline with no drafts yet;
  // zero-scrape regeneration shows a non-blocking overlay on top of existing drafts!
  const showFullLoadingSkeleton = !hasDrafts && (isDrafting || isExtractingDossier || isRegenerating);
  const showRegenOverlay = hasDrafts && (isRegenerating || isDrafting);
  const normalizedHighlight = highlightedSourceUrl
    ? normalizeUrlForMatch(highlightedSourceUrl)
    : null;
  const wordLimitTarget = lengthMode === 'short' ? 75 : 105;

  return (
    <section
      aria-labelledby="drafts-panel-heading"
      className="h-full flex flex-col neo-card overflow-hidden"
    >
      {/* Header + Controls + Underlined Tabs */}
      <div className="px-5 sm:px-6 pt-4 pb-0 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414]">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
          <div className="min-w-0">
            <h2
              id="drafts-panel-heading"
              className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.08em] text-black dark:text-white"
            >
              Personalized Email Drafts
            </h2>
            <p className="mt-0.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
              {activeTabConfig.subtitle}
            </p>
          </div>

          {hasDrafts && qaScore !== null ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border-2 border-black px-2.5 py-0.5 text-[11px] font-mono font-bold tabular-nums shadow-[2px_2px_0px_#000000] whitespace-nowrap ${
                qaPassed ? 'bg-[#34D399] text-black' : 'bg-[#FACC15] text-black'
              }`}
            >
              {qaPassed ? (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {qaPassed ? `QA PASSED: ${qaScore}/100` : `NEEDS REVIEW: ${qaScore}/100`}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-black dark:border-white bg-[#34D399] text-black px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase whitespace-nowrap">
              <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Stage 3 Quality Gate Active</span>
            </span>
          )}
        </div>

        {/* Controls Row: One-Click Tone Toggles + Length Toggle + Zero-Scrape Savings Badge */}
        {dossierResult && (
          <div className="space-y-2.5 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* Tone Toggle Segmented Control */}
                <div
                  role="group"
                  aria-label="Email tone"
                  className="inline-flex items-center rounded-lg border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] p-0.5 shadow-[2px_2px_0px_#000000]"
                >
                  {TONE_OPTIONS.map((t) => {
                    const active = tone === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={isDrafting || isRegenerating || isExtractingDossier}
                        onClick={() => handleToneSelect(t)}
                        aria-pressed={active}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-display font-bold uppercase tracking-wide transition-colors disabled:opacity-50 ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-[#2A2A2A]'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>

                {/* Length Mode Toggle */}
                <div
                  role="group"
                  aria-label="Email length mode"
                  className="inline-flex items-center rounded-lg border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] p-0.5 shadow-[2px_2px_0px_#000000]"
                >
                  {LENGTH_OPTIONS.map((opt) => {
                    const active = lengthMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isDrafting || isRegenerating || isExtractingDossier}
                        onClick={() => handleLengthSelect(opt.id)}
                        aria-pressed={active}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold transition-colors disabled:opacity-50 ${
                          active
                            ? 'bg-[#FACC15] text-black'
                            : 'text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-[#2A2A2A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onRegenerateDrafts(tone, focusSignal, lengthMode)}
                  disabled={isDrafting || isRegenerating || isExtractingDossier}
                  title="Re-run Stage 2 drafting & Stage 3 QA using the cached dossier (0 scrapes)"
                  className="neo-btn-secondary inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[11px] font-bold uppercase tracking-wide disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isRegenerating ? 'animate-spin text-[#2563EB]' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Regen</span>
                </button>
              </div>

              {/* Zero-Scrape Savings Badge + Cost + Word Count */}
              <div className="flex flex-wrap items-center gap-1.5">
                {lastRegenDurationMs !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full border-2 border-black bg-[#34D399] text-black px-2.5 py-0.5 text-[10px] font-mono font-bold tabular-nums shadow-[2px_2px_0px_#000000] whitespace-nowrap">
                    <Zap className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Zero-Scrape Regen • {(lastRegenDurationMs / 1000).toFixed(1)}s</span>
                  </span>
                )}

                {draftsResult && (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] px-2.5 py-0.5 text-[10px] font-mono font-bold tabular-nums text-black dark:text-white">
                      <Coins
                        className="w-3 h-3 text-[#2563EB] dark:text-[#FACC15]"
                        aria-hidden="true"
                      />
                      <span>Draft+QA: {formatCostUsd(totalDraftAndQaCost)}</span>
                    </span>
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums px-2.5 py-0.5 rounded-full border-2 border-black whitespace-nowrap ${
                        isOverWordLimit
                          ? 'bg-[#FCA5A5] text-black'
                          : liveWordCount > wordLimitTarget
                          ? 'bg-[#FACC15] text-black'
                          : 'bg-[#34D399] text-black'
                      }`}
                    >
                      {liveWordCount} words
                    </span>
                  </>
                )}
              </div>
            </div>

            {focusSignal && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 max-w-full rounded-full border-2 border-black bg-[#FACC15] text-black px-3 py-0.5 text-[11px] font-bold shadow-[2px_2px_0px_#000000]">
                  <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">Anchored Signal: {focusSignal}</span>
                  <button
                    type="button"
                    onClick={onClearFocusSignal}
                    disabled={isRegenerating || isDrafting}
                    aria-label="Clear focused signal"
                    className="hover:bg-black/15 rounded-full p-0.5 shrink-0 disabled:opacity-40"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Clean Underlined Variant Selector Tabs */}
        <div
          role="tablist"
          aria-label="Email draft variants"
          className="flex items-center gap-5 overflow-x-auto -mb-[2px]"
        >
          {VARIANT_TABS.map((variant) => {
            const isSelected = variant.id === selectedVariantId;
            const tabDraft = draftsResult?.drafts.find((d) => d.variantType === variant.id);
            return (
              <button
                key={variant.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedVariantId(variant.id)}
                className={`pb-2.5 pt-1 inline-flex items-center gap-1.5 font-display text-xs sm:text-sm font-bold tracking-wide border-b-[3px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none ${
                  isSelected
                    ? 'border-black dark:border-[#FACC15] text-black dark:text-[#FACC15]'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                }`}
              >
                <span>{variant.label}</span>
                {tabDraft && typeof tabDraft.qualityScore === 'number' && (
                  <span
                    className={`px-1.5 py-0.2 rounded border border-black font-mono text-[10px] font-bold leading-tight ${
                      tabDraft.qualityPassed
                        ? 'bg-[#34D399] text-black'
                        : 'bg-[#FACC15] text-black'
                    }`}
                  >
                    {tabDraft.qualityScore}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Panel Body */}
      <div className="relative p-5 sm:p-6 flex-1 flex flex-col gap-4">
        {/* Non-blocking Zero-Scrape Regeneration Overlay (Right Panel Only) */}
        {showRegenOverlay && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-20 bg-[#FAF9F5]/85 dark:bg-[#0B0B0B]/85 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center"
          >
            <div className="max-w-sm w-full rounded-xl border-2 border-black dark:border-white bg-white dark:bg-[#161616] shadow-[4px_4px_0px_#000000] dark:shadow-[4px_4px_0px_#FACC15] p-5 space-y-3">
              <div className="w-10 h-10 mx-auto rounded-xl border-2 border-black bg-[#2563EB] text-[#FACC15] flex items-center justify-center shadow-[2px_2px_0px_#000000]">
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-xs sm:text-sm font-bold uppercase tracking-wide text-black dark:text-white">
                  Regenerating from cached dossier (0 scrapes)...
                </p>
                <p className="mt-1 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Running Stage 2 drafting &amp; Stage 3 QA with{' '}
                  <strong className="text-black dark:text-white">{tone}</strong> tone ·{' '}
                  <strong className="text-black dark:text-white">
                    {lengthMode === 'short' ? 'Short <75w' : 'Standard <105w'}
                  </strong>
                  {focusSignal ? ' · Anchored Signal' : ''}.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Error State */}
        {draftError && (
          <div
            role="alert"
            className="rounded-xl border-2 border-black dark:border-red-400 bg-[#FEE2E2] dark:bg-red-950/80 px-4 py-3.5 shadow-[3px_3px_0px_#000000] flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle
                className="w-4 h-4 mt-0.5 text-red-700 dark:text-red-300 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-display text-xs font-bold uppercase tracking-wide text-red-950 dark:text-red-200">
                  Stage 2 / 3 Pipeline Error
                </p>
                <p className="mt-1 text-xs font-medium text-red-900 dark:text-red-200/95 leading-relaxed">
                  {draftError.error}
                </p>
              </div>
            </div>
            {dossierResult && (
              <button
                type="button"
                onClick={() => onRegenerateDrafts(tone, focusSignal, lengthMode)}
                disabled={isDrafting || isRegenerating}
                className="neo-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase shrink-0"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Loading State (Initial Pipeline Run Only) */}
        {showFullLoadingSkeleton ? (
          <div className="flex-1 flex flex-col gap-4">
            <div className="rounded-xl border-2 border-black dark:border-white bg-[#2563EB] text-white px-4 py-3.5 shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#FACC15] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Loader2
                  className="w-4 h-4 animate-spin text-[#FACC15] shrink-0"
                  aria-hidden="true"
                />
                <span className="font-display text-xs font-bold uppercase tracking-[0.06em]">
                  {isExtractingDossier
                    ? 'Stage 1 crawling & verifying dossier before drafting...'
                    : 'Drafting 3 variants & running Stage 3 Quality Gate + Self-Healing QA...'}
                </span>
              </div>
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full border-2 border-black bg-[#FACC15] text-black uppercase">
                {tone}
              </span>
            </div>

            <div className="space-y-4 animate-pulse flex-1">
              <div className="space-y-1.5">
                <div className="h-3.5 w-28 rounded bg-neutral-200 dark:bg-[#2A2A2A]" />
                <div className="h-11 w-full rounded-lg border-2 border-black/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#111111]" />
              </div>
              <div className="space-y-1.5 flex-1">
                <div className="h-3.5 w-36 rounded bg-neutral-200 dark:bg-[#2A2A2A]" />
                <div className="h-52 w-full rounded-lg border-2 border-black/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#111111]" />
              </div>
            </div>
          </div>
        ) : !hasDrafts ? (
          /* Empty State prior to first pipeline run */
          <div className="flex-1 flex flex-col justify-between gap-5">
            <div className="rounded-xl border-2 border-black dark:border-white bg-[#2563EB] text-white px-4 py-3.5 shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#FACC15]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-xs font-bold uppercase tracking-[0.08em]">
                  Stage 2 Drafting + Stage 3 Self-Healing QA Ready
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full border-2 border-black bg-[#34D399] text-black font-mono text-[10px] font-bold uppercase">
                  Judge v1.0
                </span>
              </div>
              <p className="mt-1.5 text-xs text-blue-50 leading-relaxed">
                Click <strong>Run Research Pipeline</strong> above to crawl the target company,
                extract verified signals, draft 3 personalized variants, and automatically grade and
                self-heal each draft through the Stage 3 Quality Gate.
              </p>
            </div>

            <div className="flex-1 rounded-xl border-2 border-dashed border-black/40 dark:border-white/30 bg-[#FAF9F5] dark:bg-[#111111] p-6 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#FACC15] border-2 border-black shadow-[3px_3px_0px_#000000] flex items-center justify-center text-black">
                <Mail className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-wide text-black dark:text-white">
                  3 QA-Verified Variants Will Appear Here
                </h3>
                <p className="mt-1 text-xs font-medium text-neutral-600 dark:text-neutral-400 max-w-md leading-relaxed">
                  Each Trigger-Based, Problem-Focused, and Ultra-Short draft is audited for word
                  count, spam buzzwords, and strict URL citations — with 1 automatic repair pass if
                  any check fails.
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* Live Editable Draft Workspace with Stage 3 Quality Gate Banner */
          <div className="flex-1 flex flex-col gap-4">
            {/* Real Stage 3 Quality Gate Banner */}
            <div
              className={`rounded-xl border-2 border-black dark:border-white px-4 py-3.5 shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#FACC15] space-y-2 ${
                qaPassed
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#FEF3C7] dark:bg-[#3A2808] text-black dark:text-amber-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border-2 border-black px-2.5 py-0.5 text-[11px] font-mono font-bold uppercase whitespace-nowrap ${
                      qaPassed
                        ? 'bg-[#34D399] text-black'
                        : 'bg-[#FCA5A5] text-black'
                    }`}
                  >
                    {qaPassed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {qaPassed
                        ? `QA PASSED: ${qaScore ?? 0}/100`
                        : `NEEDS REVIEW: ${qaScore ?? 0}/100`}
                    </span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full border-2 border-black px-2 py-0.5 text-[10px] font-mono font-bold uppercase whitespace-nowrap ${
                      safeCitedUrls.length > 0
                        ? 'bg-white text-black'
                        : 'bg-[#FCA5A5] text-black'
                    }`}
                  >
                    <Link2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>
                      {safeCitedUrls.length > 0 ? 'Citations Verified' : 'Citations Missing'}
                    </span>
                  </span>

                  <span className="inline-flex items-center rounded-full border-2 border-black bg-[#FAF9F5] text-black px-2 py-0.5 text-[10px] font-mono font-bold tabular-nums whitespace-nowrap">
                    {liveWordCount} words
                  </span>

                  {wasRepaired && initialQaScore !== null && qaScore !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full border-2 border-black bg-[#FACC15] text-black px-2.5 py-0.5 text-[10px] font-mono font-bold whitespace-nowrap">
                      <Wrench className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>
                        Auto-Repaired (Initial {initialQaScore} → Final {qaScore})
                      </span>
                    </span>
                  )}
                </div>

                <span
                  className={`font-mono text-[10px] font-bold tabular-nums ${
                    qaPassed ? 'text-blue-100' : 'text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {((draftsResult?.durationMs ?? 0) / 1000).toFixed(1)}s total
                </span>
              </div>

              {qaNotes && (
                <p
                  className={`text-xs font-medium leading-relaxed ${
                    qaPassed ? 'text-blue-50' : 'text-neutral-900 dark:text-amber-100'
                  }`}
                >
                  {qaNotes}
                </p>
              )}

              {!qaPassed && qaIssues.length > 0 && (
                <ul className="pt-1 pl-4 list-disc space-y-0.5 text-[11px] font-semibold text-red-900 dark:text-amber-200">
                  {qaIssues.map((issue, idx) => (
                    <li key={idx}>{issue}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Editable Subject Line */}
            <div>
              <label
                htmlFor="draft-subject-input"
                className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
              >
                Subject Line
              </label>
              <input
                id="draft-subject-input"
                type="text"
                value={currentSubject}
                onChange={(e) =>
                  setEditedSubjects((prev) => ({
                    ...prev,
                    [selectedVariantId]: e.target.value,
                  }))
                }
                className="w-full rounded-lg border-2 border-black dark:border-white/85 bg-[#FAF9F5] dark:bg-[#111111] px-3.5 py-2.5 text-sm font-semibold text-black dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#161616] focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            {/* Editable Email Body */}
            <div className="flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="draft-body-editor"
                  className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white"
                >
                  Email Body ({activeTabConfig.label})
                </label>
                <span
                  className={`font-mono text-[11px] font-bold tabular-nums ${
                    isOverWordLimit
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  {liveWordCount} / 120 max words
                </span>
              </div>
              <textarea
                id="draft-body-editor"
                rows={9}
                value={currentBody}
                onChange={(e) =>
                  setEditedBodies((prev) => ({
                    ...prev,
                    [selectedVariantId]: e.target.value,
                  }))
                }
                className="flex-1 min-h-[205px] w-full rounded-lg border-2 border-black dark:border-white/85 bg-[#FAF9F5] dark:bg-[#111111] p-4 text-sm text-black dark:text-white leading-relaxed resize-y focus:outline-none focus:bg-white dark:focus:bg-[#161616] focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            {/* Interactive Cross-Highlighting Cited Sources Pills */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Link2
                    className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#FACC15]"
                    aria-hidden="true"
                  />
                  <span className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white">
                    Cited Sources ({safeCitedUrls.length})
                  </span>
                </div>
                {safeCitedUrls.length > 0 && (
                  <span className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
                    Hover or click pill to highlight matching signal on left
                  </span>
                )}
              </div>

              {safeCitedUrls.length === 0 ? (
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  No source URLs cited on this variant.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {safeCitedUrls.map((url) => {
                    const isHighlighted =
                      normalizedHighlight !== null &&
                      normalizeUrlForMatch(url) === normalizedHighlight;
                    return (
                      <div
                        key={url}
                        onMouseEnter={() => onHoverSourceUrl(url)}
                        onMouseLeave={() => onHoverSourceUrl(null)}
                        className={`inline-flex items-center rounded-full border-2 overflow-hidden transition-all ${
                          isHighlighted
                            ? 'border-[#2563EB] dark:border-[#FACC15] bg-[#2563EB] text-white dark:bg-[#FACC15] dark:text-black shadow-[2px_2px_0px_#000000]'
                            : 'border-black dark:border-white bg-[#FAF9F5] dark:bg-[#111111] text-black dark:text-white hover:bg-[#FACC15] hover:text-black dark:hover:bg-[#FACC15] dark:hover:text-black'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onClickSourceUrl(url)}
                          title="Click to highlight & scroll to matching signal in Dossier"
                          className="pl-3 pr-2 py-1 text-[11px] font-mono font-bold cursor-pointer focus-visible:outline-none"
                        >
                          {formatSourceLabel(url)}
                        </button>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${formatSourceLabel(url)} in new tab`}
                          title="Open verified source URL in new tab"
                          className="pr-2.5 pl-1.5 py-1 border-l border-current/25 hover:bg-black/10 transition-colors"
                        >
                          <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="px-5 sm:px-6 py-3.5 border-t-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] px-3 py-1 text-xs font-mono font-bold tabular-nums text-black dark:text-white">
          <Link2 className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#FACC15]" aria-hidden="true" />
          <span>
            {safeCitedUrls.length} {safeCitedUrls.length === 1 ? 'CITED SOURCE' : 'CITED SOURCES'}
          </span>
        </span>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!hasDrafts || isDrafting || isRegenerating}
            onClick={() => void handleCopyDraft()}
            className="neo-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {copied ? (
              <>
                <Check
                  className="w-3.5 h-3.5 text-emerald-600 dark:text-[#34D399]"
                  aria-hidden="true"
                />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy Draft</span>
              </>
            )}
          </button>

          {hasDrafts && !isDrafting && !isRegenerating ? (
            <a
              href={buildGmailComposeUrl(currentSubject, currentBody)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                showToast({
                  title: 'Opening Gmail Compose',
                  description: `Pre-filled "${activeTabConfig.label}" draft (${liveWordCount} words).`,
                  variant: 'info',
                })
              }
              className="neo-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open in Gmail</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="neo-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap opacity-50 cursor-not-allowed"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open in Gmail</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
