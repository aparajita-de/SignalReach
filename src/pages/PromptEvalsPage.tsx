import { FlaskConical, Play } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const RUBRIC_DIMENSIONS = [
  {
    name: 'Factual Grounding',
    target: '100%',
    description: 'Verifies every company detail in the email links back to a retrieved dossier URL.',
  },
  {
    name: 'Zero-Hallucination Citation Check',
    target: '0 violations',
    description: 'Flags unsupported metrics, invented customer logos, or ungrounded role assumptions.',
  },
  {
    name: 'First-Touch Brevity',
    target: '65–115 words',
    description: 'Evaluates scannability, reading grade level, and concise opening hook structure.',
  },
  {
    name: 'CTA & Persona Alignment',
    target: '>= 90%',
    description: 'Confirms the closing ask matches the requested CTA and tone without spam triggers.',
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
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Prompt Evals
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Benchmark prompt revisions against golden prospect sets for citation accuracy, QA pass
            rate, and latency.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunEvalSuite}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          <span>Run Eval Suite</span>
        </button>
      </div>

      {/* Rubric Table */}
      <section className="rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31]">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#232F4D] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            QA Gate Evaluation Rubric
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            4 criteria
          </span>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-[#232F4D]">
          {RUBRIC_DIMENSIONS.map((dim) => (
            <div
              key={dim.name}
              className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {dim.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {dim.description}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                Target: {dim.target}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Eval History Empty State */}
      <section className="rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31]">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#232F4D] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Evaluation Run History
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            0 runs
          </span>
        </div>

        <div className="p-8 flex flex-col items-center justify-center text-center">
          <div className="w-10 h-10 rounded-lg bg-violet-50 dark:bg-violet-500/12 border border-violet-200/70 dark:border-violet-500/20 flex items-center justify-center text-violet-600 dark:text-violet-400">
            <FlaskConical className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            No evaluation benchmarks executed yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
            Run history comparing prompt versions, QA pass percentages, citation fidelity, and
            average latency will appear here once the evaluation harness is connected.
          </p>
        </div>
      </section>
    </div>
  );
}
