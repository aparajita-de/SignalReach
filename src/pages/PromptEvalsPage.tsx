import { FlaskConical, Play } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const RUBRIC_DIMENSIONS = [
  {
    name: 'Factual Grounding',
    target: '100%',
    description:
      'Verifies every company detail in the email links back to a retrieved dossier URL.',
  },
  {
    name: 'Zero-Hallucination Citation Check',
    target: '0 violations',
    description:
      'Flags unsupported metrics, invented customer logos, or ungrounded role assumptions.',
  },
  {
    name: 'First-Touch Brevity',
    target: '65–115 words',
    description: 'Evaluates scannability, reading grade level, and concise opening hook structure.',
  },
  {
    name: 'CTA & Persona Alignment',
    target: '>= 90%',
    description:
      'Confirms the closing ask matches the requested CTA and tone without spam triggers.',
  },
];

export function PromptEvalsPage() {
  const { showToast } = useToast();

  const handleRunEvalSuite = () => {
    showToast({
      title: 'Prompt evaluation harness not yet connected',
      description: 'Golden dataset execution and rubric scoring will be wired in an upcoming phase.',
      variant: 'info',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-black dark:text-white">
            Prompt Evals
          </h1>
          <p className="mt-1 text-sm font-medium text-neutral-700 dark:text-neutral-300">
            Benchmark prompt revisions against golden prospect sets for citation accuracy, QA pass
            rate, and latency.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunEvalSuite}
          className="neo-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
        >
          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          <span>Run Eval Suite</span>
        </button>
      </div>

      {/* Rubric Table */}
      <section className="neo-card overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-black dark:text-white">
            QA Gate Evaluation Rubric
          </h2>
          <span className="px-2.5 py-0.5 rounded-full border-2 border-black bg-[#FACC15] text-black text-[11px] font-mono font-bold tabular-nums">
            4 CRITERIA
          </span>
        </div>

        <div className="divide-y-2 divide-black/15 dark:divide-white/15">
          {RUBRIC_DIMENSIONS.map((dim) => (
            <div
              key={dim.name}
              className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="font-display text-sm font-bold text-black dark:text-white">
                  {dim.name}
                </p>
                <p className="mt-0.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  {dim.description}
                </p>
              </div>
              <span className="inline-flex items-center px-3 py-1 rounded-full border-2 border-black bg-[#34D399] text-black text-[11px] font-mono font-bold tabular-nums whitespace-nowrap shrink-0 self-start sm:self-center">
                TARGET: {dim.target}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Eval History Empty State */}
      <section className="neo-card overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-black dark:text-white">
            Evaluation Run History
          </h2>
          <span className="px-2.5 py-0.5 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] text-[11px] font-mono font-bold tabular-nums text-black dark:text-white">
            0 RUNS
          </span>
        </div>

        <div className="p-8 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-xl bg-[#2563EB] border-2 border-black shadow-[3px_3px_0px_#000000] flex items-center justify-center text-white">
            <FlaskConical className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="mt-4 font-display text-sm font-bold uppercase tracking-wide text-black dark:text-white">
            No evaluation benchmarks executed yet
          </p>
          <p className="mt-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 max-w-md leading-relaxed">
            Run history comparing prompt versions, QA pass percentages, citation fidelity, and
            average latency will appear here once the evaluation harness is connected.
          </p>
        </div>
      </section>
    </div>
  );
}
