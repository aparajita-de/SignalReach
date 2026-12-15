import { BarChart3, Clock, Coins, ShieldCheck } from 'lucide-react';
import type { BenchmarkMetrics } from '../types/signalreach';

interface AnalyticsCostsPageProps {
  metrics: BenchmarkMetrics;
}

export function AnalyticsCostsPage({ metrics }: AnalyticsCostsPageProps) {
  const kpiCards = [
    {
      label: 'Total Pipeline Runs',
      value: metrics.totalRuns.toLocaleString(),
      subtext: 'Single & bulk executions',
      icon: BarChart3,
      badgeBg: 'bg-[#2563EB] text-white',
    },
    {
      label: 'Domain Cache Hit Rate',
      value: `${metrics.cacheHitRate}%`,
      subtext: 'Reused account dossiers',
      icon: ShieldCheck,
      badgeBg: 'bg-[#34D399] text-black',
    },
    {
      label: 'Average Latency',
      value: `${metrics.avgLatencySeconds.toFixed(1)}s`,
      subtext: 'End-to-end research + QA',
      icon: Clock,
      badgeBg: 'bg-[#FACC15] text-black',
    },
    {
      label: 'Estimated Avg Cost',
      value: `$${metrics.avgCostUsd.toFixed(4)}`,
      subtext: `${metrics.totalTokensUsed.toLocaleString()} total tokens`,
      icon: Coins,
      badgeBg: 'bg-white text-black',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-black dark:text-white">
          Analytics &amp; Costs
        </h1>
        <p className="mt-1 text-sm font-medium text-neutral-700 dark:text-neutral-300">
          Track cache efficiency, QA gate pass rates, pipeline latency, and per-lead model token
          spend.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="neo-card p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-neutral-600 dark:text-neutral-400">
                  {card.label}
                </span>
                <div
                  className={`w-8 h-8 rounded-lg border-2 border-black shadow-[2px_2px_0px_#000000] flex items-center justify-center shrink-0 ${card.badgeBg}`}
                  aria-hidden="true"
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold font-mono tabular-nums text-black dark:text-white">
                {card.value}
              </p>
              <p className="mt-1 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                {card.subtext}
              </p>
            </div>
          );
        })}
      </div>

      {/* Chart Empty-State Containers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 neo-card overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-black dark:text-white">
              Token Spend &amp; Cache Savings
            </h2>
            <span className="px-2.5 py-0.5 rounded-full border-2 border-black bg-[#34D399] text-black text-[11px] font-mono font-bold tabular-nums">
              $0.00 SAVED
            </span>
          </div>
          <div className="flex-1 min-h-[220px] p-8 flex flex-col items-center justify-center text-center">
            <p className="font-display text-sm font-bold uppercase tracking-wide text-black dark:text-white">
              {metrics.totalTokensUsed > 0
                ? `${metrics.totalTokensUsed.toLocaleString()} Tokens Recorded`
                : 'No cost telemetry recorded yet'}
            </p>
            <p className="mt-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 max-w-sm leading-relaxed">
              Per-stage token consumption charts (search grounding, dossier synthesis, draft
              generation, and QA verification) will expand here as pipeline runs accumulate.
            </p>
          </div>
        </section>

        <section className="lg:col-span-5 neo-card overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-black dark:text-white">
              Latency Breakdown by Stage
            </h2>
            <span className="px-2.5 py-0.5 rounded-full border-2 border-black bg-[#FACC15] text-black text-[11px] font-mono font-bold tabular-nums">
              p50 · p95
            </span>
          </div>
          <div className="flex-1 min-h-[220px] p-8 flex flex-col items-center justify-center text-center">
            <p className="font-display text-sm font-bold uppercase tracking-wide text-black dark:text-white">
              Awaiting benchmark runs
            </p>
            <p className="mt-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 max-w-xs leading-relaxed">
              Compare cold-fetch latency versus cached domain lookups across pipeline stages.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
