import { Globe, Link2, Radar, Target } from 'lucide-react';

const DOSSIER_SLOTS = [
  {
    letter: 'A',
    icon: Radar,
    title: 'Extracted Company Signals',
    tag: 'HIRING · LAUNCH',
    tagClass: 'bg-[#2563EB] text-white',
    description:
      'Recent product launches, funding announcements, hiring trends, and executive updates grounded in live web sources.',
  },
  {
    letter: 'B',
    icon: Target,
    title: 'Role-Specific Pain Points',
    tag: 'DIAGNOSIS',
    tagClass: 'bg-[#FACC15] text-black',
    description:
      'Hypothesis-driven operational challenges mapped directly to the prospect’s title and your sender value proposition.',
  },
  {
    letter: 'C',
    icon: Link2,
    title: 'Verified Source URLs',
    tag: 'CITATIONS',
    tagClass: 'bg-white text-black',
    description:
      'Auditable citations with publisher domains and retrieval timestamps backing every claim used in outreach.',
  },
];

export function DossierEmptyState() {
  return (
    <section
      aria-labelledby="dossier-panel-heading"
      className="h-full flex flex-col neo-card overflow-hidden"
    >
      <div className="px-5 sm:px-6 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="dossier-panel-heading"
            className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.08em] text-black dark:text-white truncate"
          >
            Verified Research Dossier
          </h2>
          <p className="mt-0.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
            Signals · Pain Points · Source URLs
          </p>
        </div>
        <span className="inline-flex items-center rounded-full border-2 border-black bg-[#FACC15] text-black px-2.5 py-0.5 text-[11px] font-mono font-bold tabular-nums whitespace-nowrap shrink-0">
          CONFIDENCE: —
        </span>
      </div>

      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
        <div className="rounded-lg border-2 border-black dark:border-white/85 bg-[#FAF9F5] dark:bg-[#111111] p-4 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-[#2563EB] border-2 border-black shadow-[2px_2px_0px_#000000] flex items-center justify-center text-white shrink-0">
            <Globe className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-black dark:text-white">
              No prospect researched yet
            </h3>
            <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
              Submit a prospect above to inspect verified company signals, inferred pain points, and
              auditable source URLs extracted before any email is drafted.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {DOSSIER_SLOTS.map((slot) => (
            <div
              key={slot.title}
              className="rounded-xl border-2 border-black dark:border-white/80 bg-white dark:bg-[#141414] p-3.5 flex items-start gap-3"
            >
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-full border-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#1C1C1C] font-display text-xs font-bold text-black dark:text-white flex items-center justify-center shrink-0 mt-0.5"
              >
                {slot.letter}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display text-xs font-bold text-black dark:text-white">
                    {slot.title}
                  </p>
                  <span
                    className={`px-2 py-0.5 rounded-md border-2 border-black text-[9px] font-bold tracking-wider ${slot.tagClass}`}
                  >
                    {slot.tag}
                  </span>
                </div>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {slot.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
