import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Coins,
  Copy,
  Link2,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import type { DomainValidationFailure } from '../services/apiClient';
import type {
  DossierRunResult,
  DraftsRunResult,
  EmailTone,
  EmailVariantType,
  Stage2EmailDraft,
} from '../types/signalreach';

interface EmailDraftsPanelProps {
  dossierResult: DossierRunResult | null;
  draftsResult: DraftsRunResult | null;
  isExtractingDossier: boolean;
  isDrafting: boolean;
  draftError: DomainValidationFailure | null;
  tone: EmailTone;
  focusSignal: string | null;
  onChangeTone: (tone: EmailTone) => void;
  onClearFocusSignal: () => void;
  onRegenerateDrafts: (nextTone?: EmailTone, nextFocusSignal?: string | null) => void;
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

const TONE_OPTIONS: EmailTone[] = ['Direct', 'Consultative', 'Executive', 'Warm'];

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
  draftError,
  tone,
  focusSignal,
  onChangeTone,
  onClearFocusSignal,
  onRegenerateDrafts,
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

  // Sync editable state whenever new Stage 2 drafts arrive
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

    // Ensure selected tab points to an available variant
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
  const isOverWordLimit = liveWordCount > 105;
  const safeCitedUrls = (activeDraft?.citedUrls ?? []).filter(isSafeHttpUrl);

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
    onChangeTone(nextTone);
    if (dossierResult && !isDrafting && !isExtractingDossier) {
      onRegenerateDrafts(nextTone, focusSignal);
    }
  };

  const hasDrafts = Boolean(draftsResult && draftsResult.drafts.length > 0);
  const showLoadingState = isDrafting || (isExtractingDossier && !hasDrafts);

  return (
    <section
      aria-labelledby="drafts-panel-heading"
      className="h-full flex flex-col neo-card overflow-hidden"
    >
      {/* Header + Phase 7 Badge + Underlined Tabs */}
      <div className="px-5 sm:px-6 pt-4 pb-0 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414]">
        {/* Top Row: Heading + Phase 7 Subtle Notice Badge */}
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

          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-black dark:border-white/80 bg-white dark:bg-[#1C1C1C] px-2.5 py-0.5 text-[10px] font-mono font-bold text-neutral-700 dark:text-neutral-300">
            <ShieldCheck
              className="w-3 h-3 text-[#2563EB] dark:text-[#FACC15] shrink-0"
              aria-hidden="true"
            />
            <span>Stage 3 Quality Gate &amp; Self-Healing QA will be wired in Phase 7</span>
          </span>
        </div>

        {/* Controls Row: Tone Selector + Regenerate + Stage 2 Cost / Word Count */}
        {dossierResult && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="draft-tone-select" className="sr-only">
                Email Tone
              </label>
              <select
                id="draft-tone-select"
                value={tone}
                disabled={isDrafting || isExtractingDossier}
                onChange={(e) => handleToneSelect(e.target.value as EmailTone)}
                className="h-8 pl-2.5 pr-7 rounded-lg border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] text-[11px] font-bold uppercase tracking-wide text-black dark:text-white shadow-[2px_2px_0px_#000000] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-50"
              >
                {TONE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    Tone: {t}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => onRegenerateDrafts(tone, focusSignal)}
                disabled={isDrafting || isExtractingDossier}
                title="Re-run Stage 2 email drafting using the cached dossier (zero re-scraping)"
                className="neo-btn-secondary inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[11px] font-bold uppercase tracking-wide disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isDrafting ? 'animate-spin text-[#2563EB]' : ''}`}
                  aria-hidden="true"
                />
                <span>Regenerate</span>
              </button>

              {focusSignal && (
                <span className="inline-flex items-center gap-1.5 max-w-[230px] rounded-full border-2 border-black bg-[#FACC15] text-black px-2.5 py-0.5 text-[10px] font-bold">
                  <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">Anchor: {focusSignal}</span>
                  <button
                    type="button"
                    onClick={onClearFocusSignal}
                    aria-label="Clear focused signal"
                    className="hover:bg-black/10 rounded-full p-0.5 shrink-0"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              )}
            </div>

            {draftsResult && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] px-2.5 py-0.5 text-[10px] font-mono font-bold tabular-nums text-black dark:text-white">
                  <Coins className="w-3 h-3 text-[#2563EB] dark:text-[#FACC15]" aria-hidden="true" />
                  <span>
                    Stage 2 ({draftsResult.tokenUsage.promptVersion}):{' '}
                    {formatCostUsd(draftsResult.tokenUsage.estimatedCostUsd)}
                  </span>
                </span>
                <span
                  className={`font-mono text-[11px] font-bold tabular-nums px-2.5 py-0.5 rounded-full border-2 border-black whitespace-nowrap ${
                    isOverWordLimit
                      ? 'bg-[#FCA5A5] text-black'
                      : 'bg-[#34D399] text-black'
                  }`}
                >
                  {liveWordCount} words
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
            return (
              <button
                key={variant.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedVariantId(variant.id)}
                className={`pb-2.5 pt-1 font-display text-xs sm:text-sm font-bold tracking-wide border-b-[3px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none ${
                  isSelected
                    ? 'border-black dark:border-[#FACC15] text-black dark:text-[#FACC15]'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {variant.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Panel Body */}
      <div className="p-5 sm:p-6 flex-1 flex flex-col gap-4">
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
                  Stage 2 Drafting Error
                </p>
                <p className="mt-1 text-xs font-medium text-red-900 dark:text-red-200/95 leading-relaxed">
                  {draftError.error}
                </p>
              </div>
            </div>
            {dossierResult && (
              <button
                type="button"
                onClick={() => onRegenerateDrafts(tone, focusSignal)}
                disabled={isDrafting}
                className="neo-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase shrink-0"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Loading State */}
        {showLoadingState ? (
          <div className="flex-1 flex flex-col gap-4">
            <div className="rounded-xl border-2 border-black dark:border-white bg-[#2563EB] text-white px-4 py-3.5 shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#FACC15] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-[#FACC15] shrink-0" aria-hidden="true" />
                <span className="font-display text-xs font-bold uppercase tracking-[0.06em]">
                  {isExtractingDossier
                    ? 'Stage 1 crawling & verifying dossier before drafting...'
                    : 'Stage 2 drafting 3 citation-backed variants...'}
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
                  Stage 2 Multi-Variant Drafting Engine Ready
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full border-2 border-black bg-[#34D399] text-black font-mono text-[10px] font-bold uppercase">
                  Prompt v1.0
                </span>
              </div>
              <p className="mt-1.5 text-xs text-blue-50 leading-relaxed">
                Click <strong>Run Research Pipeline</strong> above to automatically crawl the target
                company, verify buying signals, and draft 3 distinct citation-grounded emails under
                105 words.
              </p>
            </div>

            <div className="flex-1 rounded-xl border-2 border-dashed border-black/40 dark:border-white/30 bg-[#FAF9F5] dark:bg-[#111111] p-6 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#FACC15] border-2 border-black shadow-[3px_3px_0px_#000000] flex items-center justify-center text-black">
                <Mail className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-wide text-black dark:text-white">
                  3 Personalized Variants Will Appear Here
                </h3>
                <p className="mt-1 text-xs font-medium text-neutral-600 dark:text-neutral-400 max-w-md leading-relaxed">
                  Trigger-Based, Problem-Focused, and Ultra-Short drafts will populate with editable
                  subject lines, live word counts, clickable source citations, and 1-click Gmail
                  export.
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* Live Editable Draft Workspace */
          <div className="flex-1 flex flex-col gap-4">
            {/* Compact Cobalt Status Strip */}
            <div className="rounded-xl border-2 border-black dark:border-white bg-[#2563EB] text-white px-4 py-2.5 shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#FACC15] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FACC15] shrink-0" aria-hidden="true" />
                <span className="font-display text-xs font-bold uppercase tracking-[0.06em]">
                  {activeTabConfig.label} · Grounded in {safeCitedUrls.length}{' '}
                  {safeCitedUrls.length === 1 ? 'Verified URL' : 'Verified URLs'}
                </span>
              </div>
              <span className="font-mono text-[10px] font-bold text-blue-100 tabular-nums">
                {draftsResult?.tokenUsage.model} ·{' '}
                {((draftsResult?.durationMs ?? 0) / 1000).toFixed(1)}s
              </span>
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
                  {liveWordCount} / 105 words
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

            {/* Clickable Cited Sources Pills */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5">
                <Link2
                  className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#FACC15]"
                  aria-hidden="true"
                />
                <span className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white">
                  Cited Sources ({safeCitedUrls.length})
                </span>
              </div>

              {safeCitedUrls.length === 0 ? (
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  No source URLs cited on this variant.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {safeCitedUrls.map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#111111] hover:bg-[#FACC15] hover:text-black dark:hover:bg-[#FACC15] dark:hover:text-black px-3 py-1 text-[11px] font-mono font-bold text-black dark:text-white transition-colors"
                    >
                      <span>{formatSourceLabel(url)}</span>
                      <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </a>
                  ))}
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
            disabled={!hasDrafts || isDrafting}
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

          {hasDrafts && !isDrafting ? (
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
