import { Globe, Link2, Radar, Target } from 'lucide-react';

const DOSSIER_SLOTS = [
  {
    icon: Radar,
    title: 'Extracted Company Signals',
    description:
      'Recent product launches, funding announcements, hiring trends, and executive updates grounded in live web sources.',
  },
  {
    icon: Target,
    title: 'Role-Specific Pain Points',
    description:
      'Hypothesis-driven operational challenges mapped directly to the prospect’s title and your sender value proposition.',
  },
  {
    icon: Link2,
    title: 'Verified Source URLs',
    description:
      'Auditable citations with publisher domains and retrieval timestamps backing every claim used in outreach.',
  },
];

export function DossierEmptyState() {
  return (
    <section
      aria-labelledby="dossier-panel-heading"
      className="h-full flex flex-col rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31]"
    >
      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#232F4D] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="dossier-panel-heading"
            className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
          >
            Verified Research Dossier
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Signals · Pain Points · Source URLs
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
          0 sources
        </span>
      </div>

      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-6">
        <div className="flex flex-col items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-500/12 border border-indigo-200/70 dark:border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Globe className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No prospect researched yet
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Submit a prospect above to inspect verified company signals, inferred pain points, and
              auditable source URLs extracted before any email is drafted.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-[#232F4D] border-t border-slate-200 dark:border-[#232F4D]">
          {DOSSIER_SLOTS.map((slot) => {
            const Icon = slot.icon;
            return (
              <div key={slot.title} className="py-3.5 first:pt-4 last:pb-0 flex items-start gap-3">
                <Icon
                  className="w-4 h-4 mt-0.5 shrink-0 text-slate-400 dark:text-slate-500"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {slot.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {slot.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
