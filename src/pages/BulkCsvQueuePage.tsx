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
      description: 'CSV parsing, domain deduplication, and queue execution will be wired in an upcoming phase.',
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
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Bulk CSV Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Upload prospect lists to run parallel research dossiers with domain-level caching and QA
            gating.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#192340] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <span>Download CSV Template</span>
        </button>
      </div>

      {/* Upload Dropzone Placeholder */}
      <section className="rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] p-6">
        <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#2B3A61] bg-slate-50/70 dark:bg-[#0B1020]/60 px-6 py-10 text-center">
          <div className="mx-auto w-11 h-11 rounded-lg bg-indigo-50 dark:bg-indigo-500/12 border border-indigo-200/70 dark:border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Upload className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Drop a prospect CSV file or browse to queue a batch
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Domain research will be automatically cached across prospects sharing the same company
            domain to minimize token cost and latency.
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={handleUploadAction}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              <span>Select CSV File</span>
            </button>
          </div>
        </div>
      </section>

      {/* Schema & Empty Queue Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31]">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232F4D]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Expected CSV Schema
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#232F4D] text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5 font-medium">Column</th>
                  <th className="py-2.5 px-3 font-medium">Requirement</th>
                  <th className="py-2.5 px-5 font-medium">Example</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#232F4D]">
                {EXPECTED_COLUMNS.map((col) => (
                  <tr key={col.name}>
                    <td className="py-2.5 px-5 font-mono text-indigo-700 dark:text-indigo-300">
                      {col.name}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                      {col.required ? 'Required' : 'Optional'}
                    </td>
                    <td className="py-2.5 px-5 text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                      {col.example}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232F4D] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Active Batch Queue
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              0 queued · 0 completed
            </span>
          </div>
          <div className="flex-1 p-8 flex flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No batch jobs running
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
              Queued leads, domain cache hits, QA gate pass results, and CSV export status will
              stream into this table once bulk processing is connected.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
