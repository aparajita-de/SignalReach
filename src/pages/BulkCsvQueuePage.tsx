import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const EXPECTED_COLUMNS = [
  { name: 'full_name', required: true, example: 'Elena Rostova' },
  { name: 'role_title', required: true, example: 'VP of Engineering' },
  { name: 'company_name', required: true, example: 'Linear' },
  { name: 'company_domain', required: true, example: 'linear.app' },
  { name: 'custom_cta', required: false, example: 'Open to a 10-min walkthrough?' },
];

export function BulkCsvQueuePage() {
  const { showToast } = useToast();

  const handleUploadAction = () => {
    showToast({
      title: 'Bulk CSV ingestion not yet connected',
      description:
        'CSV parsing, domain deduplication, and queue execution will be wired in an upcoming phase.',
      variant: 'info',
    });
  };

  const handleDownloadTemplate = () => {
    const csvHeader = 'full_name,role_title,company_name,company_domain,custom_cta\n';
    const sampleRow =
      'Elena Rostova,VP of Engineering,Linear,linear.app,"Open to a 10-minute walkthrough next week?"\n';
    const blob = new Blob([csvHeader + sampleRow], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'signalreach-leads-template.csv';
    link.click();
    URL.revokeObjectURL(url);

    showToast({
      title: 'CSV template downloaded',
      description: 'Saved signalreach-leads-template.csv with the expected column headers.',
      variant: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-black dark:text-white">
            Bulk CSV Queue
          </h1>
          <p className="mt-1 text-sm font-medium text-neutral-700 dark:text-neutral-300">
            Upload prospect lists to run parallel research dossiers with domain-level caching and QA
            gating.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="neo-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <Download className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#FACC15]" aria-hidden="true" />
          <span>Download CSV Template</span>
        </button>
      </div>

      {/* Upload Dropzone */}
      <section className="neo-card p-6">
        <div className="rounded-xl border-2 border-dashed border-black dark:border-white/80 bg-[#FAF9F5] dark:bg-[#111111] px-6 py-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-[#FACC15] border-2 border-black shadow-[3px_3px_0px_#000000] flex items-center justify-center text-black">
            <Upload className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-base font-bold uppercase tracking-wide text-black dark:text-white">
            Drop a prospect CSV file or browse to queue a batch
          </h2>
          <p className="mt-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 max-w-md mx-auto leading-relaxed">
            Domain research will be automatically cached across prospects sharing the same company
            domain to minimize token cost and latency.
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={handleUploadAction}
              className="neo-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              <span>Select CSV File</span>
            </button>
          </div>
        </div>
      </section>

      {/* Schema & Empty Queue Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-5 neo-card overflow-hidden">
          <div className="px-5 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414]">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-black dark:text-white">
              Expected CSV Schema
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] font-display text-[11px] uppercase tracking-wider text-black dark:text-white">
                  <th className="py-2.5 px-5 font-bold">Column</th>
                  <th className="py-2.5 px-3 font-bold">Status</th>
                  <th className="py-2.5 px-5 font-bold">Example</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-black/10 dark:divide-white/15">
                {EXPECTED_COLUMNS.map((col) => (
                  <tr key={col.name}>
                    <td className="py-2.5 px-5 font-mono font-bold text-[#2563EB] dark:text-[#FACC15]">
                      {col.name}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border-2 border-black text-[10px] font-bold uppercase ${
                          col.required
                            ? 'bg-[#FACC15] text-black'
                            : 'bg-white text-black'
                        }`}
                      >
                        {col.required ? 'Required' : 'Optional'}
                      </span>
                    </td>
                    <td className="py-2.5 px-5 font-medium text-neutral-700 dark:text-neutral-300 truncate max-w-[160px]">
                      {col.example}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-7 neo-card overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-black dark:text-white">
              Active Batch Queue
            </h2>
            <span className="px-2.5 py-0.5 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] text-[11px] font-mono font-bold tabular-nums text-black dark:text-white">
              0 QUEUED · 0 COMPLETED
            </span>
          </div>
          <div className="flex-1 p-8 flex flex-col items-center justify-center text-center">
            <p className="font-display text-sm font-bold uppercase tracking-wide text-black dark:text-white">
              No batch jobs running
            </p>
            <p className="mt-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 max-w-sm leading-relaxed">
              Queued leads, domain cache hits, QA gate pass results, and CSV export status will
              stream into this table once bulk processing is connected.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
