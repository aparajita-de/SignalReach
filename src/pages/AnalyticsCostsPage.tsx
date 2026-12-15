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
    },
    {
      label: 'Domain Cache Hit Rate',
      value: `${metrics.cacheHitRate}%`,
      subtext: 'Reused account dossiers',
      icon: ShieldCheck,
    },
    {
      label: 'Average Latency',
      value: `${metrics.avgLatencySeconds.toFixed(1)}s`,
      subtext: 'End-to-end research + QA',
      icon: Clock,
    },
    {
      label: 'Estimated Avg Cost',
      value: `$${metrics.avgCostUsd.toFixed(4)}`,
      subtext: `${metrics.totalTokensUsed.toLocaleString()} total tokens`,
      icon: Coins,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Analytics &amp; Costs
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Track cache efficiency, QA gate pass rates, pipeline latency, and per-lead model token
          spend.
        </p>
      </div>

      {/* Zeroed KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>
                <Icon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              </div>
              <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.subtext}</p>
            </div>
          );
        })}
      </div>

      {/* Chart Empty-State Containers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232F4D] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Token Spend &amp; Cache Savings
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              $0.00 saved
            </span>
          </div>
          <div className="flex-1 min-h-[220px] p-8 flex flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No cost telemetry recorded yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
              Per-stage token consumption (search grounding, dossier synthesis, draft generation,
              and QA verification) will chart here once pipeline runs execute.
            </p>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232F4D] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Latency Breakdown by Stage
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              p50 · p95
            </span>
          </div>
          <div className="flex-1 min-h-[220px] p-8 flex flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Awaiting benchmark runs
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
              Compare cold-fetch latency versus cached domain lookups across pipeline stages.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
