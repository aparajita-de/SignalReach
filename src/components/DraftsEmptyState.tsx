import { useState } from 'react';
import { CheckCircle2, Mail, ShieldCheck } from 'lucide-react';

interface VariantPreview {
  id: string;
  label: string;
  angleTitle: string;
  angleDescription: string;
}

const VARIANT_PREVIEWS: VariantPreview[] = [
  {
    id: 'variant-a',
    label: 'Variant 1',
    angleTitle: 'Trigger-Event Signal Hook',
    angleDescription:
      'Opens with a verified recent announcement or hiring shift tied directly to the prospect’s domain and role.',
  },
  {
    id: 'variant-b',
    label: 'Variant 2',
    angleTitle: 'Operational Pain Hypothesis',
    angleDescription:
      'Leads with a concise friction hypothesis backed by public engineering or growth signals and a crisp proof point.',
  },
  {
    id: 'variant-c',
    label: 'Variant 3',
    angleTitle: 'Executive Brief',
    angleDescription:
      'Ultra-concise 60–85 word note tailored for busy executives with a single verifiable citation and low-friction CTA.',
  },
];

const QA_GATES = [
  {
    label: 'Citation Grounding',
    detail: 'Every factual claim maps to a verified dossier URL',
  },
  {
    label: 'Zero-Hallucination Guard',
    detail: 'Rejects unverified metrics, titles, or fabricated customer quotes',
  },
  {
    label: 'Brevity & Readability',
    detail: 'Enforces crisp scannability and optimal first-touch word count',
  },
  {
    label: 'CTA & Tone Alignment',
    detail: 'Matches the requested call to action without spam phrasing',
  },
];

export function DraftsEmptyState() {
  const [selectedVariantId, setSelectedVariantId] = useState<string>(VARIANT_PREVIEWS[0].id);

  const activeVariant =
    VARIANT_PREVIEWS.find((variant) => variant.id === selectedVariantId) ?? VARIANT_PREVIEWS[0];

  return (
    <section
      aria-labelledby="drafts-panel-heading"
      className="h-full flex flex-col rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31]"
    >
      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#232F4D] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="drafts-panel-heading"
            className="text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            Personalized Email Drafts &amp; QA Gate
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            3 Citation-Backed Variants · Automated Fact &amp; Tone Verification
          </p>
        </div>

        {/* Interactive variant preview switcher */}
        <div
          role="tablist"
          aria-label="Draft variant preview tabs"
          className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#0B1020] border border-slate-200 dark:border-[#232F4D]"
        >
          {VARIANT_PREVIEWS.map((variant) => {
            const isSelected = variant.id === selectedVariantId;
            return (
              <button
                key={variant.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedVariantId(variant.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  isSelected
                    ? 'bg-white dark:bg-[#192340] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {variant.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-6">
        {/* Draft Empty Preview */}
        <div className="space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-violet-50 dark:bg-violet-500/12 border border-violet-200/70 dark:border-violet-500/20 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
              <Mail className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                3 citation-backed variants will appear here
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Once the research pipeline runs, SignalReach drafts three distinct first-touch
                emails grounded strictly in verified dossier sources and scores each against the QA
                gate.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-[#0B1020]/70 border border-dashed border-slate-300 dark:border-[#232F4D] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                {activeVariant.label} · {activeVariant.angleTitle}
              </span>
              <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                0 words · 0 citations
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {activeVariant.angleDescription}
            </p>
          </div>
        </div>

        {/* QA Gate Checklist Preview */}
        <div className="border-t border-slate-200 dark:border-[#232F4D] pt-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Automated QA Gate Checks
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              0 / 4 verified
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
            {QA_GATES.map((gate) => (
              <div key={gate.label} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="w-4 h-4 mt-0.5 shrink-0 text-slate-300 dark:text-slate-600"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {gate.label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                    {gate.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
