import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import type { DossierRunResult, LeadInput } from '../types/signalreach';

interface DraftsEmptyStateProps {
  dossierResult?: DossierRunResult | null;
  lastLead?: LeadInput | null;
}

type VariantTabId = 'trigger-based' | 'problem-focused' | 'ultra-short';

interface VariantConfig {
  id: VariantTabId;
  label: string;
  angleTitle: string;
  defaultSubject: (lead?: LeadInput | null, dossier?: DossierRunResult | null) => string;
  defaultBody: (lead?: LeadInput | null, dossier?: DossierRunResult | null) => string;
}

const VARIANT_CONFIGS: VariantConfig[] = [
  {
    id: 'trigger-based',
    label: 'Trigger-Based',
    angleTitle: 'Opens with a verified buying signal & source citation',
    defaultSubject: (lead, dossier) => {
      if (lead && dossier && dossier.dossier.signals[0]) {
        return `${lead.companyName} — ${dossier.dossier.signals[0].title}`;
      }
      return '[Stage 2 Preview] Signal-grounded subject line for your prospect';
    },
    defaultBody: (lead, dossier) => {
      if (lead && dossier) {
        const firstName = lead.fullName.split(/\s+/)[0] || lead.fullName;
        const firstSignal = dossier.dossier.signals[0];
        const signalLine = firstSignal
          ? `Noticed ${lead.companyName}'s recent update around "${firstSignal.title}" (${firstSignal.sourceUrl}).`
          : `Reviewed ${lead.companyName}'s latest updates on ${dossier.domain}.`;
        return `Hi ${firstName},\n\n${signalLine}\n\n[Stage 2 Multi-Variant Email Drafting will synthesize your value proposition into a citation-verified first-touch email in Phase 6.]\n\n${lead.preferredCta}`;
      }
      return 'Run the Research Pipeline above to crawl the target account and extract verified buying signals.\n\nIn Phase 6, Stage 2 Multi-Variant Email Drafting will automatically populate this Trigger-Based variant grounded strictly in verified dossier URLs.';
    },
  },
  {
    id: 'problem-focused',
    label: 'Problem-Focused',
    angleTitle: 'Leads with a role-specific pain hypothesis & proof point',
    defaultSubject: (lead) =>
      lead
        ? `${lead.roleTitle} priorities at ${lead.companyName}`
        : '[Stage 2 Preview] Operational pain-point subject line',
    defaultBody: (lead, dossier) => {
      if (lead && dossier) {
        const firstName = lead.fullName.split(/\s+/)[0] || lead.fullName;
        const pain = dossier.dossier.inferredPainPoints[0];
        const painLine = pain
          ? `Teams scaling like ${lead.companyName} often run into friction around: ${pain}`
          : `Given your focus as ${lead.roleTitle} at ${lead.companyName}, wanted to share a quick hypothesis.`;
        return `Hi ${firstName},\n\n${painLine}\n\n[Stage 2 Problem-Focused synthesis will weave your sender case study and CTA here in Phase 6.]\n\n${lead.preferredCta}`;
      }
      return 'Leads with a concise operational friction hypothesis mapped directly to the prospect’s title, backed by public engineering or growth signals and a crisp proof point.\n\nStage 2 Multi-Variant Email Drafting will be wired in Phase 6.';
    },
  },
  {
    id: 'ultra-short',
    label: 'Ultra-Short',
    angleTitle: 'Crisp 60–85 word executive note with one citation',
    defaultSubject: (lead) =>
      lead
        ? `Quick note for ${lead.fullName.split(/\s+/)[0]} @ ${lead.companyName}`
        : '[Stage 2 Preview] Executive brief subject line',
    defaultBody: (lead, dossier) => {
      if (lead && dossier) {
        const firstName = lead.fullName.split(/\s+/)[0] || lead.fullName;
        return `${firstName} — saw ${dossier.dossier.signals.length} verified updates across ${dossier.domain}.\n\n[Stage 2 Ultra-Short executive brief (60–85 words) will render here in Phase 6.]\n\n${lead.preferredCta}`;
      }
      return 'Ultra-concise 60–85 word note tailored for busy executives with a single verifiable citation and low-friction CTA.\n\nStage 2 Multi-Variant Email Drafting will be wired in Phase 6.';
    },
  },
];

const QA_GATES = [
  'Citation Grounding',
  'Zero-Hallucination Guard',
  'Brevity & Scannability',
  'CTA & Tone Alignment',
];

export function DraftsEmptyState({ dossierResult, lastLead }: DraftsEmptyStateProps) {
  const { showToast } = useToast();
  const [selectedVariantId, setSelectedVariantId] = useState<VariantTabId>('trigger-based');
  const [draftSubjects, setDraftSubjects] = useState<Record<VariantTabId, string>>({
    'trigger-based': VARIANT_CONFIGS[0].defaultSubject(null, null),
    'problem-focused': VARIANT_CONFIGS[1].defaultSubject(null, null),
    'ultra-short': VARIANT_CONFIGS[2].defaultSubject(null, null),
  });
  const [draftBodies, setDraftBodies] = useState<Record<VariantTabId, string>>({
    'trigger-based': VARIANT_CONFIGS[0].defaultBody(null, null),
    'problem-focused': VARIANT_CONFIGS[1].defaultBody(null, null),
    'ultra-short': VARIANT_CONFIGS[2].defaultBody(null, null),
  });
  const [copied, setCopied] = useState(false);

  // Refresh template previews whenever a new dossier finishes
  useEffect(() => {
    setDraftSubjects({
      'trigger-based': VARIANT_CONFIGS[0].defaultSubject(lastLead, dossierResult),
      'problem-focused': VARIANT_CONFIGS[1].defaultSubject(lastLead, dossierResult),
      'ultra-short': VARIANT_CONFIGS[2].defaultSubject(lastLead, dossierResult),
    });
    setDraftBodies({
      'trigger-based': VARIANT_CONFIGS[0].defaultBody(lastLead, dossierResult),
      'problem-focused': VARIANT_CONFIGS[1].defaultBody(lastLead, dossierResult),
      'ultra-short': VARIANT_CONFIGS[2].defaultBody(lastLead, dossierResult),
    });
  }, [dossierResult, lastLead]);

  const activeVariant =
    VARIANT_CONFIGS.find((variant) => variant.id === selectedVariantId) ?? VARIANT_CONFIGS[0];

  const currentSubject = draftSubjects[selectedVariantId];
  const currentBody = draftBodies[selectedVariantId];
  const citedSourcesCount = dossierResult?.dossier.signals.length ?? 0;
  const wordCount = currentBody.trim() ? currentBody.trim().split(/\s+/).length : 0;

  const handleCopyDraft = async () => {
    const fullText = `Subject: ${currentSubject}\n\n${currentBody}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      showToast({
        title: `${activeVariant.label} draft copied`,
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

  const handleExportToGmail = () => {
    const mailtoUrl = `mailto:?subject=${encodeURIComponent(currentSubject)}&body=${encodeURIComponent(
      currentBody
    )}`;
    const link = document.createElement('a');
    link.href = mailtoUrl;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast({
      title: 'Exported to Mail Composer',
      description: `Prepared "${activeVariant.label}" draft (${wordCount} words) for sending.`,
      variant: 'info',
    });
  };

  return (
    <section
      aria-labelledby="drafts-panel-heading"
      className="h-full flex flex-col neo-card overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 sm:px-6 pt-4 pb-0 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414]">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="min-w-0">
            <h2
              id="drafts-panel-heading"
              className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.08em] text-black dark:text-white"
            >
              Personalized Email Drafts
            </h2>
            <p className="mt-0.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
              {activeVariant.angleTitle}
            </p>
          </div>
          <span className="font-mono text-[11px] font-bold tabular-nums px-2.5 py-0.5 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] text-black dark:text-white whitespace-nowrap shrink-0">
            {wordCount} WORDS
          </span>
        </div>

        {/* Clean Underlined Variant Tabs */}
        <div
          role="tablist"
          aria-label="Email draft variants"
          className="flex items-center gap-5 overflow-x-auto -mb-[2px]"
        >
          {VARIANT_CONFIGS.map((variant) => {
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

      {/* Main Editor Body */}
      <div className="p-5 sm:p-6 flex-1 flex flex-col gap-5">
        {/* Full-Width Cobalt Blue QA Gate Banner */}
        <div className="rounded-xl border-2 border-black dark:border-white bg-[#2563EB] text-white px-4 py-3.5 shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#FACC15]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FACC15] shrink-0" aria-hidden="true" />
              <span className="font-display text-xs font-bold uppercase tracking-[0.08em]">
                {dossierResult
                  ? 'QA Gate Armed · Dossier Citations Grounded'
                  : 'QA Gate Ready · Stage 2 Drafting Wired in Phase 6'}
              </span>
            </div>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full border-2 border-black bg-[#34D399] text-black font-mono text-[10px] font-bold uppercase">
              {dossierResult ? `${citedSourcesCount} Sources Ready` : '4/4 Checks Armed'}
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-medium text-blue-50">
            {QA_GATES.map((gate) => (
              <span key={gate} className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                <span>{gate}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Subject Input */}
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
              setDraftSubjects((prev) => ({
                ...prev,
                [selectedVariantId]: e.target.value,
              }))
            }
            className="w-full rounded-lg border-2 border-black dark:border-white/85 bg-[#FAF9F5] dark:bg-[#111111] px-3.5 py-2.5 text-sm font-semibold text-black dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#161616] focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        {/* Body Editor */}
        <div className="flex-1 flex flex-col">
          <label
            htmlFor="draft-body-editor"
            className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
          >
            Email Body ({activeVariant.label})
          </label>
          <textarea
            id="draft-body-editor"
            rows={9}
            value={currentBody}
            onChange={(e) =>
              setDraftBodies((prev) => ({
                ...prev,
                [selectedVariantId]: e.target.value,
              }))
            }
            className="flex-1 min-h-[200px] w-full rounded-lg border-2 border-black dark:border-white/85 bg-[#FAF9F5] dark:bg-[#111111] p-4 text-sm text-black dark:text-white leading-relaxed resize-y focus:outline-none focus:bg-white dark:focus:bg-[#161616] focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>
      </div>

      {/* Bottom Action Bar: Cited Sources Pill Left + Export & Copy Buttons Right */}
      <div className="px-5 sm:px-6 py-3.5 border-t-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] px-3 py-1 text-xs font-mono font-bold tabular-nums text-black dark:text-white">
          <Link2 className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#FACC15]" aria-hidden="true" />
          <span>
            {citedSourcesCount} {citedSourcesCount === 1 ? 'CITED SOURCE' : 'CITED SOURCES'}
          </span>
        </span>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyDraft()}
            className="neo-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#34D399]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy Draft</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportToGmail}
            className="neo-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export to Gmail</span>
          </button>
        </div>
      </div>
    </section>
  );
}
