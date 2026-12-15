import { useCallback, useEffect, useRef, useState } from 'react';
import { EmailDraftsPanel } from '../components/EmailDraftsPanel';
import { PipelineStepper } from '../components/PipelineStepper';
import { ProspectForm } from '../components/ProspectForm';
import { ResearchDossierPanel } from '../components/ResearchDossierPanel';
import { useSenderProfiles } from '../context/SenderProfilesContext';
import { useToast } from '../context/ToastContext';
import {
  enqueueResearchPipelineApi,
  fetchLeadRecordApi,
  generateEmailDraftsApi,
  type DomainValidationFailure,
} from '../services/apiClient';
import type {
  DossierRunResult,
  DraftsRunResult,
  EmailTone,
  JobStreamEvent,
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

export function ResearchWorkspacePage({
  onRefreshMetrics,
}: ResearchWorkspacePageProps) {
  const { profiles, defaultProfile, selectedProfileId, selectProfile, loading } =
    useSenderProfiles();
  const { showToast } = useToast();

  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [isRegeneratingDrafts, setIsRegeneratingDrafts] = useState(false);
  const [securityAlert, setSecurityAlert] = useState<DomainValidationFailure | null>(null);
  const [draftError, setDraftError] = useState<DomainValidationFailure | null>(null);
  const [dossierResult, setDossierResult] = useState<DossierRunResult | null>(null);
  const [draftsResult, setDraftsResult] = useState<DraftsRunResult | null>(null);
  const [lastLead, setLastLead] = useState<LeadInput | null>(null);
  const [tone, setTone] = useState<EmailTone>('Direct');
  const [focusSignal, setFocusSignal] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<ActiveJobTracker | null>(null);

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

  useEffect(() => {
    return () => {
      closeActiveStream();
    };
  }, [closeActiveStream]);

  const executeAsyncResearchPipeline = useCallback(
    async (lead: LeadInput, forceRefresh: boolean): Promise<string | null> => {
      closeActiveStream();
      setIsPipelineRunning(true);
      setSecurityAlert(null);
      setDraftError(null);
      setDossierResult(null);
      setDraftsResult(null);
      setFocusSignal(null);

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
        // Only treat as fatal if job hasn't already transitioned to ready/failed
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
    [closeActiveStream, onRefreshMetrics, showToast, tone]
  );

  // Fast Stage 2+3 regeneration on an existing leadId (zero re-scraping)
  const executeStage2Regeneration = async (
    leadId: string,
    lead: LeadInput,
    selectedTone: EmailTone,
    selectedFocusSignal: string | null
  ): Promise<void> => {
    setIsRegeneratingDrafts(true);
    setDraftError(null);

    try {
      const idempotencyKey = `drafts:${leadId}:${selectedTone}:${Date.now()}`;
      const draftRes = await generateEmailDraftsApi(
        {
          leadId,
          senderValueProp: lead.valueProposition,
          senderCta: lead.preferredCta,
          tone: selectedTone,
          focusSignal: selectedFocusSignal ?? undefined,
        },
        idempotencyKey
      );

      if (!draftRes.ok) {
        setDraftError(draftRes.failure);
        showToast({
          title: 'Stage 2 drafting failed',
          description: draftRes.failure.error,
          variant: 'warning',
        });
        return;
      }

      setDraftsResult(draftRes.data);
      void onRefreshMetrics();

      const totalCount = draftRes.data.drafts.length;
      const passedCount =
        draftRes.data.qaSummary?.passedCount ??
        draftRes.data.drafts.filter((d) => d.qualityPassed).length;
      const repairedCount =
        draftRes.data.qaSummary?.repairedCount ??
        draftRes.data.drafts.filter((d) => d.wasRepaired).length;

      showToast({
        title: `Regenerated ${totalCount} QA-verified variants`,
        description: `QA Passed ${passedCount}/${totalCount}${
          repairedCount > 0 ? ` · ${repairedCount} auto-repaired` : ''
        } (${selectedTone} tone).`,
        variant: passedCount === totalCount ? 'success' : 'info',
      });
    } finally {
      setIsRegeneratingDrafts(false);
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
    nextFocusSignal: string | null = focusSignal
  ) => {
    if (!dossierResult || !lastLead || isPipelineRunning || isRegeneratingDrafts) return;
    void executeStage2Regeneration(dossierResult.leadId, lastLead, nextTone, nextFocusSignal);
  };

  const handleFocusSignal = (signalTitle: string) => {
    if (!dossierResult || !lastLead || isPipelineRunning || isRegeneratingDrafts) return;
    setFocusSignal(signalTitle);
    void executeStage2Regeneration(dossierResult.leadId, lastLead, tone, signalTitle);
  };

  const handleClearFocusSignal = () => {
    setFocusSignal(null);
    if (dossierResult && lastLead && !isPipelineRunning && !isRegeneratingDrafts) {
      void executeStage2Regeneration(dossierResult.leadId, lastLead, tone, null);
    }
  };

  const isAnyBusy = isPipelineRunning || isRegeneratingDrafts;
  const isDossierLoading =
    isPipelineRunning &&
    (!activeJob ||
      activeJob.currentStep === 'queued' ||
      activeJob.currentStep === 'cache' ||
      activeJob.currentStep === 'scrape' ||
      activeJob.currentStep === 'dossier');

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
      </div>

      {/* Top Card: Prospect & Value Proposition Form */}
      <ProspectForm
        profiles={profiles}
        defaultProfile={defaultProfile}
        selectedProfileId={selectedProfileId}
        onSelectProfile={selectProfile}
        profilesLoading={loading}
        isValidatingDomain={isAnyBusy}
        securityAlert={securityAlert}
        onDismissSecurityAlert={() => setSecurityAlert(null)}
        onRunPipeline={handleRunPipeline}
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
            isDrafting={isAnyBusy}
          />
        </div>
        <div className="lg:col-span-7">
          <EmailDraftsPanel
            dossierResult={dossierResult}
            draftsResult={draftsResult}
            isExtractingDossier={isDossierLoading}
            isDrafting={isPipelineRunning || isRegeneratingDrafts}
            draftError={draftError}
            tone={tone}
            focusSignal={focusSignal}
            onChangeTone={setTone}
            onClearFocusSignal={handleClearFocusSignal}
            onRegenerateDrafts={handleRegenerateDrafts}
          />
        </div>
      </div>
    </div>
  );
}
