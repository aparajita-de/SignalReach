import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Coins,
  Cpu,
  Database,
  Globe,
  Link2,
  RefreshCw,
  ShieldCheck,
  Target,
} from 'lucide-react';
import type { DossierRunResult, Stage1SignalType } from '../types/signalreach';
import { DossierEmptyState } from './DossierEmptyState';

interface ResearchDossierPanelProps {
  dossierResult: DossierRunResult | null;
  isLoading: boolean;
  onForceRefresh: () => void;
  activeFocusSignal?: string | null;
  onFocusSignal?: (signalTitle: string) => void;
  isDrafting?: boolean;
  highlightedSourceUrl?: string | null;
  scrollTargetUrl?: { url: string; nonce: number } | null;
}

const SIGNAL_TYPE_META: Record<
  Stage1SignalType,
  { label: string; badgeClass: string }
> = {
  hiring: {
    label: 'HIRING',
    badgeClass: 'bg-[#2563EB] text-white border-black',
  },
  product_launch: {
    label: 'PRODUCT LAUNCH',
    badgeClass: 'bg-[#FACC15] text-black border-black',
  },
  news: {
    label: 'NEWS',
    badgeClass: 'bg-white text-black border-black',
  },
  pricing: {
    label: 'PRICING',
    badgeClass: 'bg-[#34D399] text-black border-black',
  },
  positioning: {
    label: 'POSITIONING',
    badgeClass: 'bg-[#E0E7FF] text-black border-black',
  },
  expansion: {
    label: 'EXPANSION',
    badgeClass: 'bg-[#BAE6FD] text-black border-black',
  },
};

function getLetterBadge(index: number): string {
  return String.fromCharCode(65 + (index % 26));
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatDurationSec(ms: number): string {
  const sec = ms / 1000;
  return sec < 0.1 ? '0.1s' : `${sec.toFixed(1)}s`;
}

function formatCostUsd(costUsd: number): string {
  if (costUsd === 0) return '$0.0000';
  if (costUsd < 0.01) return `$${costUsd.toFixed(4)}`;
  return `$${costUsd.toFixed(3)}`;
}

function normalizeUrlForMatch(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return raw.trim().replace(/\/+$/, '').toLowerCase();
  }
}

export function ResearchDossierPanel({
  dossierResult,
  isLoading,
  onForceRefresh,
  activeFocusSignal,
  onFocusSignal,
  isDrafting = false,
  highlightedSourceUrl = null,
  scrollTargetUrl = null,
}: ResearchDossierPanelProps) {
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  const signalCardRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const normalizedHighlight = highlightedSourceUrl
    ? normalizeUrlForMatch(highlightedSourceUrl)
    : null;

  useEffect(() => {
    if (!scrollTargetUrl || !dossierResult) return;
    const targetNorm = normalizeUrlForMatch(scrollTargetUrl.url);
    const matchingIdx = dossierResult.dossier.signals.findIndex(
      (sig) => normalizeUrlForMatch(sig.sourceUrl) === targetNorm
    );
    if (matchingIdx >= 0) {
      const node = signalCardRefs.current.get(matchingIdx);
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [scrollTargetUrl, dossierResult]);

  if (isLoading && !dossierResult) {
    return (
      <section
        aria-labelledby="dossier-loading-heading"
        className="h-full flex flex-col neo-card overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-center justify-between gap-3">
          <div>
            <h2
              id="dossier-loading-heading"
              className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.08em] text-black dark:text-white"
            >
              Verified Research Dossier
            </h2>
            <p className="mt-0.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Crawling pages &amp; extracting citation-backed signals via Stage 1 LLM...
            </p>
          </div>
          <RefreshCw
            className="w-4 h-4 text-[#2563EB] dark:text-[#FACC15] animate-spin shrink-0"
            aria-hidden="true"
          />
        </div>
        <div className="p-5 sm:p-6 space-y-5 animate-pulse">
          <div className="space-y-2">
            <div className="h-3.5 w-36 rounded bg-neutral-200 dark:bg-[#2A2A2A]" />
            <div className="h-16 w-full rounded-lg border-2 border-black/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#111111]" />
          </div>
          <div className="space-y-3">
            <div className="h-3.5 w-44 rounded bg-neutral-200 dark:bg-[#2A2A2A]" />
            <div className="h-24 w-full rounded-xl border-2 border-black/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#111111]" />
            <div className="h-24 w-full rounded-xl border-2 border-black/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#111111]" />
          </div>
        </div>
      </section>
    );
  }

  if (!dossierResult) {
    return <DossierEmptyState />;
  }

  const { dossier, tokenUsage } = dossierResult;
  const confidencePct = Math.round(dossier.confidenceScore * 100);

  return (
    <section
      aria-labelledby="dossier-panel-heading"
      className="h-full flex flex-col neo-card overflow-hidden"
    >
      {/* Header + Top Badges */}
      <div className="px-5 sm:px-6 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="dossier-panel-heading"
            className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.08em] text-black dark:text-white"
          >
            Verified Research Dossier
          </h2>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-black bg-[#FACC15] text-black px-2.5 py-0.5 text-[11px] font-bold font-mono tabular-nums shadow-[2px_2px_0px_#000000] whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>CONFIDENCE: {confidencePct}%</span>
            </span>

            <button
              type="button"
              onClick={onForceRefresh}
              disabled={isLoading}
              title="Bypass 14-day cache, re-crawl pages, and re-run Stage 1 extraction"
              className="neo-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg disabled:opacity-50 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <RefreshCw
                className={`w-3 h-3 ${isLoading ? 'animate-spin text-[#2563EB]' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Status Badges Row: Cache Hit / Fresh Crawl + Stage 1 Cost */}
        <div className="flex flex-wrap items-center gap-2">
          {dossierResult.cacheHit ? (
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-black bg-[#34D399] text-black px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap">
              <Database className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>14-Day Cache Hit</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-black bg-[#2563EB] text-white px-2.5 py-0.5 text-[11px] font-bold font-mono tabular-nums uppercase whitespace-nowrap">
              <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Fresh Crawl ({formatDurationSec(dossierResult.crawlDurationMs)})</span>
            </span>
          )}

          <span className="inline-flex items-center gap-1 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] px-2.5 py-0.5 text-[11px] font-bold font-mono tabular-nums text-black dark:text-white whitespace-nowrap">
            <Coins className="w-3 h-3 text-[#2563EB] dark:text-[#FACC15]" aria-hidden="true" />
            <span>Stage 1: {formatCostUsd(tokenUsage.estimatedCostUsd)}</span>
          </span>
        </div>

        {/* Monospace Metadata Line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
          <span className="text-black dark:text-white font-bold">{dossierResult.domain}</span>
          <span aria-hidden="true">·</span>
          <span>{tokenUsage.model}</span>
          <span aria-hidden="true">·</span>
          <span>LLM {formatDurationSec(dossierResult.llmDurationMs)}</span>
          <span aria-hidden="true">·</span>
          <span>{tokenUsage.totalTokens.toLocaleString()} tokens</span>
        </div>
      </div>

      {/* Main Dossier Body */}
      <div className="flex-1 divide-y-2 divide-black/15 dark:divide-white/15">
        {/* Boxed Company Profile Summary */}
        <div className="px-5 sm:px-6 py-4">
          <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-black dark:text-white mb-2">
            Company Profile
          </h3>
          <div className="rounded-lg border-2 border-black dark:border-white/85 bg-[#FAF9F5] dark:bg-[#111111] p-3.5">
            <p className="text-sm text-neutral-900 dark:text-neutral-100 leading-relaxed">
              {dossier.companySummary}
            </p>
          </div>
        </div>

        {/* Lettered Extracted Buying Signals (A, B, C...) */}
        <div className="px-5 sm:px-6 py-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-black dark:text-white">
              Verified Buying Signals
            </h3>
            <span className="px-2 py-0.5 rounded-full border-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#111111] text-[10px] font-mono font-bold tabular-nums text-black dark:text-white">
              {dossier.signals.length} GROUNDED
            </span>
          </div>

          {dossier.signals.length === 0 ? (
            <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400 leading-relaxed">
              No citation-verified signals passed the strict URL grounding filter for this crawl.
            </p>
          ) : (
            <div className="space-y-3">
              {dossier.signals.map((signal, idx) => {
                const typeStyle =
                  SIGNAL_TYPE_META[signal.signalType] ?? SIGNAL_TYPE_META.positioning;
                const safeHref = isSafeHttpUrl(signal.sourceUrl);
                const letter = getLetterBadge(idx);
                const isCitationHighlighted =
                  normalizedHighlight !== null &&
                  normalizeUrlForMatch(signal.sourceUrl) === normalizedHighlight;
                const isAnchored = activeFocusSignal === signal.title;

                return (
                  <div
                    key={`${signal.title}-${idx}`}
                    ref={(el) => {
                      if (el) {
                        signalCardRefs.current.set(idx, el);
                      } else {
                        signalCardRefs.current.delete(idx);
                      }
                    }}
                    className={`rounded-xl border-2 p-3.5 space-y-2.5 transition-all duration-200 ${
                      isCitationHighlighted
                        ? 'border-[#2563EB] dark:border-[#FACC15] bg-[#EFF6FF] dark:bg-[#1E293B]/75 ring-4 ring-[#2563EB]/35 dark:ring-[#FACC15]/40 shadow-[4px_4px_0px_#2563EB] dark:shadow-[4px_4px_0px_#FACC15] -translate-y-0.5'
                        : isAnchored
                        ? 'border-black dark:border-[#FACC15] bg-[#FEFCE8] dark:bg-[#1F1C10] shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#FACC15]'
                        : 'border-black dark:border-white/90 bg-white dark:bg-[#141414] shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#FACC15]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`w-7 h-7 rounded-full border-2 border-black dark:border-white font-display text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isCitationHighlighted
                            ? 'bg-[#2563EB] text-white border-black'
                            : isAnchored
                            ? 'bg-[#FACC15] text-black border-black'
                            : 'bg-[#FAF9F5] dark:bg-[#1C1C1C] text-black dark:text-white'
                        }`}
                      >
                        {letter}
                      </span>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-display text-xs sm:text-sm font-bold text-black dark:text-white leading-snug">
                            {signal.title}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isCitationHighlighted && (
                              <span className="inline-flex items-center gap-1 rounded-md border-2 border-black bg-[#2563EB] text-white px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wide">
                                <Link2 className="w-2.5 h-2.5" aria-hidden="true" />
                                <span>Cited</span>
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center rounded-md border-2 px-2 py-0.5 text-[10px] font-bold tracking-wider whitespace-nowrap shrink-0 ${typeStyle.badgeClass}`}
                            >
                              {typeStyle.label}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                          {signal.detail}
                        </p>

                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                          {safeHref ? (
                            <a
                              href={signal.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[#2563EB] dark:text-[#FACC15] hover:underline underline-offset-4"
                            >
                              <span>Verify Source</span>
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                          ) : (
                            <span />
                          )}

                          {onFocusSignal && (
                            <button
                              type="button"
                              disabled={isDrafting || isLoading}
                              onClick={() => onFocusSignal(signal.title)}
                              className={`inline-flex items-center gap-1 rounded-lg border-2 border-black px-2.5 py-1 text-[10px] font-display font-bold uppercase tracking-wide shadow-[2px_2px_0px_#000000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all disabled:opacity-50 ${
                                isAnchored
                                  ? 'bg-[#FACC15] text-black'
                                  : 'bg-[#FAF9F5] dark:bg-[#1C1C1C] text-black dark:text-white dark:border-white/85 hover:bg-[#FACC15] hover:text-black'
                              }`}
                            >
                              {isAnchored ? (
                                <>
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  <span>Anchored</span>
                                </>
                              ) : (
                                <>
                                  <span>Lead email with this</span>
                                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Inferred Pain Points */}
        {dossier.inferredPainPoints.length > 0 && (
          <div className="px-5 sm:px-6 py-4 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Target
                className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#FACC15]"
                aria-hidden="true"
              />
              <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-black dark:text-white">
                Inferred Pain Points
              </h3>
            </div>
            <ul className="space-y-2 pl-4 list-disc marker:text-black dark:marker:text-[#FACC15] text-xs font-medium text-neutral-800 dark:text-neutral-200 leading-relaxed">
              {dossier.inferredPainPoints.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Pill-Bordered Tech Stack Tags */}
        {dossier.techStack.length > 0 && (
          <div className="px-5 sm:px-6 py-4 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Cpu
                className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#34D399]"
                aria-hidden="true"
              />
              <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-black dark:text-white">
                Detected Tech Stack
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {dossier.techStack.map((tech) => (
                <span
                  key={tech}
                  className="inline-flex items-center rounded-full border-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#111111] px-2.5 py-0.5 text-[11px] font-mono font-bold text-black dark:text-white"
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Collapsible Verified Source Pages Footer */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#FAF9F5] dark:bg-[#141414]">
          <button
            type="button"
            onClick={() => setSourcesExpanded((prev) => !prev)}
            aria-expanded={sourcesExpanded}
            className="w-full flex items-center justify-between gap-2 text-xs font-bold text-black dark:text-white hover:text-[#2563EB] dark:hover:text-[#FACC15] transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 uppercase tracking-wide font-display text-[11px]">
              {sourcesExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Verified Crawled Sources ({dossierResult.pageSummaries.length})</span>
            </span>
            <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
              {dossierResult.leadId}
            </span>
          </button>

          {sourcesExpanded && (
            <ul className="mt-3 space-y-1.5 pl-5 text-[11px]">
              {dossierResult.pageSummaries.map((page) => (
                <li
                  key={page.url}
                  className="flex items-center justify-between gap-2 text-neutral-700 dark:text-neutral-300"
                >
                  {isSafeHttpUrl(page.url) ? (
                    <a
                      href={page.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono font-semibold truncate hover:text-[#2563EB] dark:hover:text-[#FACC15] underline underline-offset-2"
                    >
                      {page.path}
                    </a>
                  ) : (
                    <span className="font-mono truncate">{page.path}</span>
                  )}
                  <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400 shrink-0">
                    {page.charCount.toLocaleString()} chars
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
