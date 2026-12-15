import { useCallback, useEffect, useRef, useState } from 'react';
import { History } from 'lucide-react';
import { EmailDraftsPanel } from '../components/EmailDraftsPanel';
import { PipelineStepper } from '../components/PipelineStepper';
import { ProspectForm } from '../components/ProspectForm';
import { RecentLeadsDrawer } from '../components/RecentLeadsDrawer';
import { ResearchDossierPanel } from '../components/ResearchDossierPanel';
import { useSenderProfiles } from '../context/SenderProfilesContext';
import { useToast } from '../context/ToastContext';
import {
  enqueueResearchPipelineApi,
  fetchLeadRecordApi,
  fetchRecentLeadsApi,
  regenerateLeadDraftsApi,
  type DomainValidationFailure,
} from '../services/apiClient';
import type {
  DossierRunResult,
  DraftsRunResult,
  EmailLengthMode,
  EmailTone,
  JobStreamEvent,
  LeadHistorySummary,
  LeadInput,
  PipelineJobStatus,
  PipelineStepName,
} from '../types/signalreach';

interface ResearchWorkspacePageProps {
  onRefreshMetrics: () => Promise<void>;
}

interface ActiveJobTracker {
  jobId: string;
  leadId: string;
  status: PipelineJobStatus;
  currentStep: PipelineStepName;
  lastMessage: string;
  attempt: number;
  maxAttempts: number;
  startedAtMs: number;
  elapsedMs: number;
  errorMessage: string | null;
}

const VALID_UI_TONES: readonly EmailTone[] = ['Direct', 'Consultative', 'Casual'];

export function ResearchWorkspacePage({
  onRefreshMetrics,
}: ResearchWorkspacePageProps) {
  const { profiles, defaultProfile, selectedProfileId, selectProfile, loading } =
    useSenderProfiles();
  const { showToast } = useToast();

  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [isRegeneratingDrafts, setIsRegeneratingDrafts] = useState(false);
  const [lastRegenDurationMs, setLastRegenDurationMs] = useState<number | null>(null);
  const [securityAlert, setSecurityAlert] = useState<DomainValidationFailure | null>(null);
  const [draftError, setDraftError] = useState<DomainValidationFailure | null>(null);
  const [dossierResult, setDossierResult] = useState<DossierRunResult | null>(null);
  const [draftsResult, setDraftsResult] = useState<DraftsRunResult | null>(null);
  const [lastLead, setLastLead] = useState<LeadInput | null>(null);
  const [externalLead, setExternalLead] = useState<{ lead: LeadInput; nonce: number } | null>(null);
  const [tone, setTone] = useState<EmailTone>('Direct');
  const [lengthMode, setLengthMode] = useState<EmailLengthMode>('standard');
  const [focusSignal, setFocusSignal] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<ActiveJobTracker | null>(null);

  // Citation <-> Signal Cross-Highlighting State
  const [hoveredSourceUrl, setHoveredSourceUrl] = useState<string | null>(null);
  const [pinnedSourceUrl, setPinnedSourceUrl] = useState<string | null>(null);
  const [scrollTargetUrl, setScrollTargetUrl] = useState<{ url: string; nonce: number } | null>(
    null
  );
  const pinTimeoutRef = useRef<number | null>(null);

  // Recent Leads History Drawer State
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [recentLeads, setRecentLeads] = useState<LeadHistorySummary[]>([]);
  const [isLoadingRecentLeads, setIsLoadingRecentLeads] = useState(false);
  const [loadingLeadId, setLoadingLeadId] = useState<string | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const timerRef = useRef<number | null>(null);

  const closeActiveStream = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const refreshRecentLeads = useCallback(async () => {
    setIsLoadingRecentLeads(true);
    try {
      const res = await fetchRecentLeadsApi();
      setRecentLeads(res.leads);
    } catch {
      // Silently preserve existing list on transient poll error
    } finally {
      setIsLoadingRecentLeads(false);
    }
  }, []);

  useEffect(() => {
    void refreshRecentLeads();
    return () => {
      closeActiveStream();
      if (pinTimeoutRef.current !== null) {
        window.clearTimeout(pinTimeoutRef.current);
      }
    };
  }, [closeActiveStream, refreshRecentLeads]);

  const handleClickSourceUrl = useCallback((url: string) => {
    setPinnedSourceUrl(url);
    setScrollTargetUrl({ url, nonce: Date.now() });
    if (pinTimeoutRef.current !== null) {
      window.clearTimeout(pinTimeoutRef.current);
    }
    pinTimeoutRef.current = window.setTimeout(() => {
      setPinnedSourceUrl(null);
      pinTimeoutRef.current = null;
    }, 3500);
  }, []);

  const executeAsyncResearchPipeline = useCallback(
    async (lead: LeadInput, forceRefresh: boolean): Promise<string | null> => {
      closeActiveStream();
      setIsPipelineRunning(true);
      setLastRegenDurationMs(null);
      setSecurityAlert(null);
      setDraftError(null);
      setDossierResult(null);
      setDraftsResult(null);
      setFocusSignal(null);
      setHoveredSourceUrl(null);
      setPinnedSourceUrl(null);

      const normalizedKeyPart = lead.companyDomain
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9.-]/g, '_')
        .slice(0, 48);
      const idempotencyKey = `research:${normalizedKeyPart}:${
        forceRefresh ? 'refresh' : 'std'
      }:${Date.now()}`;

      const enqueueRes = await enqueueResearchPipelineApi(
        {
          fullName: lead.fullName,
          role: lead.roleTitle,
          companyName: lead.companyName,
          companyDomain: lead.companyDomain,
          senderValueProp: lead.valueProposition,
          senderCta: lead.preferredCta,
          tone,
          forceRefresh,
        },
        idempotencyKey
      );

      if (!enqueueRes.ok) {
        setIsPipelineRunning(false);
        setSecurityAlert(enqueueRes.failure);
        return null;
      }

      const { jobId, leadId, domain } = enqueueRes.data;
      const normalizedLead: LeadInput = { ...lead, companyDomain: domain };
      setLastLead(normalizedLead);

      const startedAtMs = Date.now();
      setActiveJob({
        jobId,
        leadId,
        status: 'queued',
        currentStep: 'queued',
        lastMessage: `Job queued for ${lead.companyName} (${domain})...`,
        attempt: 1,
        maxAttempts: 3,
        startedAtMs,
        elapsedMs: 0,
        errorMessage: null,
      });

      timerRef.current = window.setInterval(() => {
        setActiveJob((prev) => {
          if (!prev || prev.status === 'ready' || prev.status === 'failed') {
            return prev;
          }
          return { ...prev, elapsedMs: Date.now() - prev.startedAtMs };
        });
      }, 100);

      // Open Server-Sent Events (SSE) progress stream
      const source = new EventSource(`/api/jobs/${encodeURIComponent(jobId)}/stream`);
      eventSourceRef.current = source;

      source.onmessage = (messageEvent) => {
        let evt: JobStreamEvent;
        try {
          evt = JSON.parse(messageEvent.data) as JobStreamEvent;
        } catch {
          return;
        }

        setActiveJob((prev) => ({
          jobId: evt.jobId,
          leadId: evt.leadId,
          status: evt.status,
          currentStep: evt.step,
          lastMessage: evt.message,
          attempt: evt.attempt,
          maxAttempts: evt.maxAttempts,
          startedAtMs: prev?.startedAtMs ?? startedAtMs,
          elapsedMs:
            typeof evt.latencyMs === 'number'
              ? evt.latencyMs
              : Date.now() - (prev?.startedAtMs ?? startedAtMs),
          errorMessage: evt.error ?? null,
        }));

        if (evt.status === 'ready') {
          closeActiveStream();
          void (async () => {
            try {
              const persisted = await fetchLeadRecordApi(evt.leadId);

              const nextDossier: DossierRunResult = {
                leadId: persisted.leadId,
                domain: persisted.domain,
                cacheHit: persisted.cacheHit,
                cachedAt: persisted.cachedAt,
                crawlDurationMs: persisted.crawlDurationMs,
                llmDurationMs: persisted.llmDurationMs,
                tokenUsage: persisted.tokenUsage,
                dossier: persisted.dossier,
                sourceUrls: persisted.sourceUrls,
                pageSummaries: persisted.pageSummaries,
              };

              const nextDrafts: DraftsRunResult = {
                leadId: persisted.leadId,
                drafts: persisted.drafts,
                tokenUsage: persisted.draftTokenUsage ?? {
                  model: persisted.tokenUsage.model,
                  promptVersion: 'v1.0',
                  promptTokens: 0,
                  completionTokens: 0,
                  totalTokens: 0,
                  estimatedCostUsd: 0,
                  ledgerEntryId: '',
                },
                qaSummary: persisted.qaSummary,
                durationMs: persisted.latencyMs,
              };

              setDossierResult(nextDossier);
              setDraftsResult(nextDrafts);
              void onRefreshMetrics();
              void refreshRecentLeads();

              const totalCount = persisted.drafts.length;
              const passedCount =
                persisted.qaSummary?.passedCount ??
                persisted.drafts.filter((d) => d.qualityPassed).length;
              const repairedCount =
                persisted.qaSummary?.repairedCount ??
                persisted.drafts.filter((d) => d.wasRepaired).length;

              showToast({
                title: `Pipeline ready for ${persisted.companyName}`,
                description: `${persisted.dossier.signals.length} verified signals · QA Passed ${passedCount}/${totalCount}${
                  repairedCount > 0 ? ` (${repairedCount} auto-repaired)` : ''
                } in ${(persisted.latencyMs / 1000).toFixed(1)}s.`,
                variant: 'success',
              });
            } catch (fetchErr) {
              const msg =
                fetchErr instanceof Error
                  ? fetchErr.message
                  : 'Unable to load completed research results.';
              setActiveJob((prev) =>
                prev
                  ? {
                      ...prev,
                      status: 'failed',
                      currentStep: 'failed',
                      errorMessage: msg,
                    }
                  : prev
              );
            } finally {
              setIsPipelineRunning(false);
            }
          })();
        } else if (evt.status === 'failed') {
          closeActiveStream();
          setIsPipelineRunning(false);
          void onRefreshMetrics();
          showToast({
            title: 'Research pipeline failed',
            description: evt.error || evt.message,
            variant: 'warning',
          });
        }
      };

      source.onerror = () => {
        setActiveJob((prev) => {
          if (!prev || prev.status === 'ready' || prev.status === 'failed') {
            return prev;
          }
          closeActiveStream();
          setIsPipelineRunning(false);
          return {
            ...prev,
            status: 'failed',
            currentStep: 'failed',
            errorMessage: 'Lost connection to live pipeline progress stream. Click Retry Pipeline.',
          };
        });
      };

      return domain;
    },
    [closeActiveStream, onRefreshMetrics, refreshRecentLeads, showToast, tone]
  );

  // Zero-Scrape Regeneration via POST /api/leads/:leadId/regenerate (0 scrapes, 0 Stage 1)
  const executeZeroScrapeRegeneration = async (
    leadId: string,
    selectedTone: EmailTone,
    selectedFocusSignal: string | null,
    selectedLengthMode: EmailLengthMode
  ): Promise<void> => {
    setIsRegeneratingDrafts(true);
    setDraftError(null);

    try {
      const idempotencyKey = `regen:${leadId}:${selectedTone}:${selectedLengthMode}:${Date.now()}`;
      const regenRes = await regenerateLeadDraftsApi(
        leadId,
        {
          tone: selectedTone,
          focusSignal: selectedFocusSignal,
          lengthMode: selectedLengthMode,
          ...(lastLead?.valueProposition ? { senderValueProp: lastLead.valueProposition } : {}),
          ...(lastLead?.preferredCta ? { senderCta: lastLead.preferredCta } : {}),
        },
        idempotencyKey
      );

      if (!regenRes.ok) {
        setDraftError(regenRes.failure);
        showToast({
          title: 'Zero-scrape regeneration failed',
          description: regenRes.failure.error,
          variant: 'warning',
        });
        return;
      }

      setDraftsResult(regenRes.data);
      setLastRegenDurationMs(regenRes.data.durationMs);
      void onRefreshMetrics();
      void refreshRecentLeads();

      const totalCount = regenRes.data.drafts.length;
      const passedCount =
        regenRes.data.qaSummary?.passedCount ??
        regenRes.data.drafts.filter((d) => d.qualityPassed).length;
      const repairedCount =
        regenRes.data.qaSummary?.repairedCount ??
        regenRes.data.drafts.filter((d) => d.wasRepaired).length;

      showToast({
        title: `Zero-scrape regen complete (${(regenRes.data.durationMs / 1000).toFixed(1)}s)`,
        description: `QA Passed ${passedCount}/${totalCount}${
          repairedCount > 0 ? ` · ${repairedCount} auto-repaired` : ''
        } · ${selectedTone} · ${selectedLengthMode === 'short' ? '<75w' : '<105w'}.`,
        variant: passedCount === totalCount ? 'success' : 'info',
      });
    } finally {
      setIsRegeneratingDrafts(false);
    }
  };

  // Load any previously researched lead instantly via GET /api/leads/:leadId
  const handleSelectHistoryLead = async (leadId: string) => {
    if (isPipelineRunning || isRegeneratingDrafts || loadingLeadId) return;
    setLoadingLeadId(leadId);
    setSecurityAlert(null);
    setDraftError(null);

    try {
      const persisted = await fetchLeadRecordApi(leadId);
      closeActiveStream();
      setActiveJob(null);
      setLastRegenDurationMs(null);
      setHoveredSourceUrl(null);
      setPinnedSourceUrl(null);

      const loadedLeadInput: LeadInput = {
        fullName: persisted.fullName,
        roleTitle: persisted.role,
        companyName: persisted.companyName,
        companyDomain: persisted.domain,
        valueProposition:
          persisted.senderValueProp ||
          defaultProfile?.valueProposition ||
          'We help high-velocity engineering teams ship faster with automated verification.',
        preferredCta:
          persisted.senderCta ||
          defaultProfile?.defaultCta ||
          'Open to a 10-minute walkthrough next week?',
      };

      setLastLead(loadedLeadInput);
      setExternalLead({ lead: loadedLeadInput, nonce: Date.now() });

      const nextDossier: DossierRunResult = {
        leadId: persisted.leadId,
        domain: persisted.domain,
        cacheHit: persisted.cacheHit,
        cachedAt: persisted.cachedAt,
        crawlDurationMs: persisted.crawlDurationMs,
        llmDurationMs: persisted.llmDurationMs,
        tokenUsage: persisted.tokenUsage,
        dossier: persisted.dossier,
        sourceUrls: persisted.sourceUrls,
        pageSummaries: persisted.pageSummaries,
      };

      const nextDrafts: DraftsRunResult | null =
        persisted.drafts.length > 0
          ? {
              leadId: persisted.leadId,
              drafts: persisted.drafts,
              tokenUsage: persisted.draftTokenUsage ?? {
                model: persisted.tokenUsage.model,
                promptVersion: 'v1.0',
                promptTokens: 0,
                completionTokens: 0,
                totalTokens: 0,
                estimatedCostUsd: 0,
                ledgerEntryId: '',
              },
              qaSummary: persisted.qaSummary,
              durationMs: persisted.draftDurationMs || persisted.latencyMs,
            }
          : null;

      // Restore active tone, lengthMode, and anchor signal from the saved drafts
      const firstDraft = persisted.drafts[0];
      if (firstDraft?.tone && VALID_UI_TONES.includes(firstDraft.tone)) {
        setTone(firstDraft.tone);
      } else {
        setTone('Direct');
      }
      setLengthMode(firstDraft?.lengthMode === 'short' ? 'short' : 'standard');
      setFocusSignal(firstDraft?.focusSignal ?? null);

      setDossierResult(nextDossier);
      setDraftsResult(nextDrafts);
      setIsHistoryOpen(false);

      showToast({
        title: `Loaded ${persisted.fullName} @ ${persisted.companyName}`,
        description: `${persisted.dossier.signals.length} cached signals · ${persisted.drafts.length} saved drafts (0 scrapes).`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Unable to load lead history',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'warning',
      });
    } finally {
      setLoadingLeadId(null);
    }
  };

  const handleRunPipeline = async (lead: LeadInput): Promise<string | null> => {
    return executeAsyncResearchPipeline(lead, false);
  };

  const handleForceRefresh = () => {
    if (!lastLead || isPipelineRunning || isRegeneratingDrafts) return;
    void executeAsyncResearchPipeline(lastLead, true);
  };

  const handleRetryPipeline = () => {
    if (!lastLead || isPipelineRunning) return;
    void executeAsyncResearchPipeline(lastLead, false);
  };

  const handleRegenerateDrafts = (
    nextTone: EmailTone = tone,
    nextFocusSignal: string | null = focusSignal,
    nextLengthMode: EmailLengthMode = lengthMode
  ) => {
    if (!dossierResult || isPipelineRunning || isRegeneratingDrafts) return;
    void executeZeroScrapeRegeneration(
      dossierResult.leadId,
      nextTone,
      nextFocusSignal,
      nextLengthMode
    );
  };

  const handleFocusSignal = (signalTitle: string) => {
    if (!dossierResult || isPipelineRunning || isRegeneratingDrafts) return;
    setFocusSignal(signalTitle);
    void executeZeroScrapeRegeneration(dossierResult.leadId, tone, signalTitle, lengthMode);
  };

  const handleClearFocusSignal = () => {
    setFocusSignal(null);
    if (dossierResult && !isPipelineRunning && !isRegeneratingDrafts) {
      void executeZeroScrapeRegeneration(dossierResult.leadId, tone, null, lengthMode);
    }
  };

  const isDossierLoading =
    isPipelineRunning &&
    (!activeJob ||
      activeJob.currentStep === 'queued' ||
      activeJob.currentStep === 'cache' ||
      activeJob.currentStep === 'scrape' ||
      activeJob.currentStep === 'dossier');

  const activeHighlightedSourceUrl = hoveredSourceUrl ?? pinnedSourceUrl;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-black dark:text-white">
            Research Workspace
          </h1>
          <p className="mt-1 text-sm font-medium text-neutral-700 dark:text-neutral-300">
            Research a target account, verify public buying signals, and generate citation-backed
            first-touch emails.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsHistoryOpen(true);
            void refreshRecentLeads();
          }}
          className="neo-btn-secondary inline-flex items-center gap-2 h-10 px-3.5 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <History className="w-4 h-4 text-[#2563EB] dark:text-[#FACC15]" aria-hidden="true" />
          <span>Recent Leads ({recentLeads.length})</span>
        </button>
      </div>

      {/* Top Card: Prospect & Value Proposition Form */}
      <ProspectForm
        profiles={profiles}
        defaultProfile={defaultProfile}
        selectedProfileId={selectedProfileId}
        onSelectProfile={selectProfile}
        profilesLoading={loading}
        isValidatingDomain={isPipelineRunning}
        securityAlert={securityAlert}
        onDismissSecurityAlert={() => setSecurityAlert(null)}
        onRunPipeline={handleRunPipeline}
        externalLead={externalLead}
      />

      {/* Live SSE Pipeline Stepper Bar */}
      {activeJob && (
        <PipelineStepper
          jobId={activeJob.jobId}
          status={activeJob.status}
          currentStep={activeJob.currentStep}
          lastMessage={activeJob.lastMessage}
          attempt={activeJob.attempt}
          maxAttempts={activeJob.maxAttempts}
          elapsedMs={activeJob.elapsedMs}
          errorMessage={activeJob.errorMessage}
          onRetry={handleRetryPipeline}
        />
      )}

      {/* Bottom Two-Column Layout: 5 cols Dossier + 7 cols Personalized Email Drafts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5">
          <ResearchDossierPanel
            dossierResult={dossierResult}
            isLoading={isDossierLoading}
            onForceRefresh={handleForceRefresh}
            activeFocusSignal={focusSignal}
            onFocusSignal={handleFocusSignal}
            isDrafting={isPipelineRunning || isRegeneratingDrafts}
            highlightedSourceUrl={activeHighlightedSourceUrl}
            scrollTargetUrl={scrollTargetUrl}
          />
        </div>
        <div className="lg:col-span-7">
          <EmailDraftsPanel
            dossierResult={dossierResult}
            draftsResult={draftsResult}
            isExtractingDossier={isDossierLoading}
            isDrafting={isPipelineRunning}
            isRegenerating={isRegeneratingDrafts}
            lastRegenDurationMs={lastRegenDurationMs}
            draftError={draftError}
            tone={tone}
            lengthMode={lengthMode}
            focusSignal={focusSignal}
            highlightedSourceUrl={activeHighlightedSourceUrl}
            onChangeTone={setTone}
            onChangeLengthMode={setLengthMode}
            onClearFocusSignal={handleClearFocusSignal}
            onRegenerateDrafts={handleRegenerateDrafts}
            onHoverSourceUrl={setHoveredSourceUrl}
            onClickSourceUrl={handleClickSourceUrl}
          />
        </div>
      </div>

      {/* Recent Leads History Slide-Over Drawer */}
      <RecentLeadsDrawer
        isOpen={isHistoryOpen}
        leads={recentLeads}
        activeLeadId={dossierResult?.leadId ?? null}
        isLoadingList={isLoadingRecentLeads}
        loadingLeadId={loadingLeadId}
        onClose={() => setIsHistoryOpen(false)}
        onRefreshList={() => void refreshRecentLeads()}
        onSelectLead={(id) => void handleSelectHistoryLead(id)}
      />
    </div>
  );
}
