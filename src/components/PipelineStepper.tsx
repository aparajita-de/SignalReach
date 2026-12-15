import {
  AlertTriangle,
  Check,
  Clock,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { PipelineJobStatus, PipelineStepName } from '../types/signalreach';

export interface PipelineStepperProps {
  jobId: string;
  status: PipelineJobStatus;
  currentStep: PipelineStepName;
  lastMessage: string;
  attempt: number;
  maxAttempts: number;
  elapsedMs: number;
  errorMessage: string | null;
  onRetry: () => void;
}

const ORDERED_STEPS: Array<{
  id: Exclude<PipelineStepName, 'queued' | 'failed'>;
  label: string;
}> = [
  { id: 'cache', label: 'Cache' },
  { id: 'scrape', label: 'Crawl' },
  { id: 'dossier', label: 'Dossier' },
  { id: 'drafting', label: 'Drafting' },
  { id: 'qa', label: 'QA Gate' },
  { id: 'ready', label: 'Ready' },
];

const STEP_RANK: Record<PipelineStepName, number> = {
  queued: -1,
  cache: 0,
  scrape: 1,
  dossier: 2,
  drafting: 3,
  qa: 4,
  ready: 5,
  failed: 5,
};

export function PipelineStepper({
  jobId,
  status,
  currentStep,
  lastMessage,
  attempt,
  maxAttempts,
  elapsedMs,
  errorMessage,
  onRetry,
}: PipelineStepperProps) {
  const activeRank = STEP_RANK[currentStep] ?? -1;
  const elapsedSec = (elapsedMs / 1000).toFixed(1);

  return (
    <section
      aria-label="Live research pipeline progress"
      className="neo-card overflow-hidden"
    >
      {/* Top Status Strip */}
      <div className="px-5 py-3 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-black px-2.5 py-0.5 text-[11px] font-mono font-bold uppercase whitespace-nowrap ${
              status === 'ready'
                ? 'bg-[#34D399] text-black'
                : status === 'failed'
                ? 'bg-[#FCA5A5] text-black'
                : 'bg-[#FACC15] text-black'
            }`}
          >
            {status === 'ready' ? (
              <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : status === 'failed' ? (
              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
            )}
            <span>
              {status === 'ready'
                ? 'Pipeline Ready'
                : status === 'failed'
                ? 'Pipeline Failed'
                : status === 'queued'
                ? 'Queued'
                : 'Streaming Live'}
            </span>
          </span>

          <span className="font-mono text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
            {jobId}
          </span>

          {attempt > 1 && (
            <span className="inline-flex items-center rounded-full border-2 border-black bg-[#FACC15] text-black px-2 py-0.5 text-[10px] font-mono font-bold">
              Retry {attempt}/{maxAttempts}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] px-2.5 py-0.5 text-[11px] font-mono font-bold tabular-nums text-black dark:text-white">
            <Clock className="w-3 h-3 text-[#2563EB] dark:text-[#FACC15]" aria-hidden="true" />
            <span>{elapsedSec}s</span>
          </span>
        </div>
      </div>

      {/* Stepper Progression Row */}
      <div className="px-5 py-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {ORDERED_STEPS.map((step, index) => {
            const isComplete =
              status === 'ready' || (status !== 'failed' && activeRank > index);
            const isCurrent =
              status !== 'ready' &&
              status !== 'failed' &&
              (activeRank === index || (activeRank === -1 && index === 0));
            const isFailedStep =
              status === 'failed' &&
              (activeRank === index || (activeRank >= ORDERED_STEPS.length - 1 && index === ORDERED_STEPS.length - 1));

            let pillStyle =
              'bg-white dark:bg-[#1C1C1C] text-neutral-500 dark:text-neutral-400 border-black/30 dark:border-white/30';
            if (isComplete) {
              pillStyle =
                'bg-[#34D399] text-black border-black shadow-[2px_2px_0px_#000000]';
            } else if (isFailedStep) {
              pillStyle =
                'bg-[#FCA5A5] text-black border-black shadow-[2px_2px_0px_#000000]';
            } else if (isCurrent) {
              pillStyle =
                'bg-[#FACC15] text-black border-black shadow-[2px_2px_0px_#000000]';
            }

            return (
              <div
                key={step.id}
                className={`flex items-center justify-between gap-2 rounded-lg border-2 px-3 py-2 transition-all ${pillStyle}`}
              >
                <span className="font-display text-xs font-bold uppercase tracking-wide truncate">
                  {step.label}
                </span>
                <span className="shrink-0">
                  {isComplete ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : isFailedStep ? (
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : isCurrent ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <span className="font-mono text-[10px] font-bold opacity-60">
                      0{index + 1}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Live SSE Log Line */}
        {status !== 'failed' && lastMessage && (
          <div className="flex items-center gap-2 text-xs font-medium text-neutral-800 dark:text-neutral-200">
            <Sparkles
              className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#FACC15] shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">{lastMessage}</span>
          </div>
        )}

        {/* Failure Banner with One-Click Retry */}
        {status === 'failed' && (
          <div
            role="alert"
            className="rounded-xl border-2 border-black dark:border-red-400 bg-[#FEE2E2] dark:bg-red-950/80 px-4 py-3 shadow-[3px_3px_0px_#000000] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle
                className="w-4 h-4 mt-0.5 text-red-700 dark:text-red-300 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-display text-xs font-bold uppercase tracking-wide text-red-950 dark:text-red-200">
                  Research Pipeline Failed (Logged to DLQ)
                </p>
                <p className="mt-0.5 text-xs font-medium text-red-900 dark:text-red-200/95 leading-relaxed">
                  {errorMessage || lastMessage || 'An unexpected pipeline error occurred.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRetry}
              className="neo-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Pipeline</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
