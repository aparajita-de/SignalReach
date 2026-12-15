import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Database,
  History,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { LeadHistorySummary } from '../types/signalreach';

interface RecentLeadsDrawerProps {
  isOpen: boolean;
  leads: LeadHistorySummary[];
  activeLeadId: string | null;
  isLoadingList: boolean;
  loadingLeadId: string | null;
  onClose: () => void;
  onRefreshList: () => void;
  onSelectLead: (leadId: string) => void;
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'Just now';
  const sec = Math.floor(diffMs / 1000);
  if (sec < 45) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function RecentLeadsDrawer({
  isOpen,
  leads,
  activeLeadId,
  isLoadingList,
  loadingLeadId,
  onClose,
  onRefreshList,
  onSelectLead,
}: RecentLeadsDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (lead) =>
        lead.fullName.toLowerCase().includes(q) ||
        lead.companyName.toLowerCase().includes(q) ||
        lead.companyDomain.toLowerCase().includes(q) ||
        lead.role.toLowerCase().includes(q)
    );
  }, [leads, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recent-leads-drawer-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close recent leads drawer"
        onClick={onClose}
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px] cursor-default"
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 w-full max-w-md h-full bg-[#FAF9F5] dark:bg-[#111111] border-l-2 border-black dark:border-white shadow-[-6px_0px_0px_#000000] dark:shadow-[-6px_0px_0px_#FACC15] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b-2 border-black dark:border-white bg-white dark:bg-[#161616] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg border-2 border-black bg-[#FACC15] text-black flex items-center justify-center shadow-[2px_2px_0px_#000000] shrink-0">
              <History className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="recent-leads-drawer-title"
                className="font-display text-sm font-bold uppercase tracking-[0.08em] text-black dark:text-white truncate"
              >
                Recent Leads ({leads.length})
              </h2>
              <p className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Click any past lead to load instantly (0 pipeline cost)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRefreshList}
              disabled={isLoadingList}
              title="Refresh recent leads"
              className="neo-btn-secondary p-2 rounded-lg disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingList ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="neo-btn-secondary p-2 rounded-lg"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="px-5 py-3 border-b-2 border-black/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#141414]">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by lead, company, or domain..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border-2 border-black dark:border-white/85 bg-white dark:bg-[#1C1C1C] text-xs font-medium text-black dark:text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
        </div>

        {/* Leads List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {isLoadingList && leads.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-neutral-600 dark:text-neutral-400">
              <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" aria-hidden="true" />
              <span className="text-xs font-medium">Loading persisted leads...</span>
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-black/35 dark:border-white/30 bg-white dark:bg-[#161616] p-6 text-center space-y-2">
              <Sparkles
                className="w-5 h-5 mx-auto text-[#2563EB] dark:text-[#FACC15]"
                aria-hidden="true"
              />
              <p className="font-display text-xs font-bold uppercase tracking-wide text-black dark:text-white">
                {leads.length === 0 ? 'No Researched Leads Yet' : 'No Matching Leads'}
              </p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {leads.length === 0
                  ? 'Run the Research Pipeline to save your first citation-verified account.'
                  : 'Try a different name, company, or domain filter.'}
              </p>
            </div>
          ) : (
            filteredLeads.map((lead) => {
              const isActive = lead.id === activeLeadId;
              const isSelecting = loadingLeadId === lead.id;
              const confidencePct = Math.round(lead.confidenceScore * 100);

              return (
                <button
                  key={lead.id}
                  type="button"
                  disabled={loadingLeadId !== null}
                  onClick={() => onSelectLead(lead.id)}
                  className={`w-full text-left rounded-xl border-2 p-3.5 space-y-2.5 transition-all disabled:opacity-70 ${
                    isActive
                      ? 'border-black dark:border-[#FACC15] bg-[#FEFCE8] dark:bg-[#221F12] shadow-[4px_4px_0px_#000000] dark:shadow-[4px_4px_0px_#FACC15]'
                      : 'border-black dark:border-white/85 bg-white dark:bg-[#161616] shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#333333] hover:-translate-y-0.5 hover:bg-[#F8FAFC] dark:hover:bg-[#1E1E1E]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-display text-sm font-bold text-black dark:text-white truncate">
                          {lead.fullName}
                        </p>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded border border-black bg-[#FACC15] text-black font-mono text-[9px] font-bold uppercase shrink-0">
                            Loaded
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300 truncate">
                        {lead.role} · <strong className="text-black dark:text-white">{lead.companyName}</strong>
                      </p>
                    </div>

                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-neutral-500 dark:text-neutral-400 shrink-0">
                      {isSelecting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                      ) : (
                        <>
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>{formatRelativeTime(lead.createdAt)}</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                    <span className="truncate font-semibold text-[#2563EB] dark:text-[#FACC15]">
                      {lead.companyDomain}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {(lead.latencyMs / 1000).toFixed(1)}s
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-black bg-[#FACC15] text-black px-2 py-0.5 text-[10px] font-mono font-bold tabular-nums">
                      Conf {confidencePct}%
                    </span>

                    {lead.avgQualityScore !== null && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border border-black px-2 py-0.5 text-[10px] font-mono font-bold tabular-nums ${
                          lead.avgQualityScore >= 75
                            ? 'bg-[#34D399] text-black'
                            : 'bg-[#FCA5A5] text-black'
                        }`}
                      >
                        <ShieldCheck className="w-2.5 h-2.5" aria-hidden="true" />
                        <span>QA {lead.avgQualityScore}/100</span>
                      </span>
                    )}

                    {lead.cacheHit && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-black bg-white dark:bg-[#1C1C1C] text-black dark:text-white px-2 py-0.5 text-[10px] font-mono font-bold">
                        <Database className="w-2.5 h-2.5 text-[#2563EB] dark:text-[#34D399]" aria-hidden="true" />
                        <span>Cached</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
