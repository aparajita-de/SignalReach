import { useState } from 'react';
import { EmailDraftsPanel } from '../components/EmailDraftsPanel';
import { ProspectForm } from '../components/ProspectForm';
import { ResearchDossierPanel } from '../components/ResearchDossierPanel';
import { useSenderProfiles } from '../context/SenderProfilesContext';
import { useToast } from '../context/ToastContext';
import {
  generateEmailDraftsApi,
  runResearchDossierApi,
  type DomainValidationFailure,
} from '../services/apiClient';
import type {
  DossierRunResult,
  DraftsRunResult,
  EmailTone,
  LeadInput,
} from '../types/signalreach';

interface ResearchWorkspacePageProps {
  onRefreshMetrics: () => Promise<void>;
}

export function ResearchWorkspacePage({
  onRefreshMetrics,
}: ResearchWorkspacePageProps) {
  const { profiles, defaultProfile, selectedProfileId, selectProfile, loading } =
    useSenderProfiles();
  const { showToast } = useToast();

  const [isExtractingDossier, setIsExtractingDossier] = useState(false);
  const [isDraftingEmails, setIsDraftingEmails] = useState(false);
  const [securityAlert, setSecurityAlert] = useState<DomainValidationFailure | null>(null);
  const [draftError, setDraftError] = useState<DomainValidationFailure | null>(null);
  const [dossierResult, setDossierResult] = useState<DossierRunResult | null>(null);
  const [draftsResult, setDraftsResult] = useState<DraftsRunResult | null>(null);
  const [lastLead, setLastLead] = useState<LeadInput | null>(null);
  const [tone, setTone] = useState<EmailTone>('Direct');
  const [focusSignal, setFocusSignal] = useState<string | null>(null);

  const executeStage2Drafting = async (
    leadId: string,
    lead: LeadInput,
    selectedTone: EmailTone,
    selectedFocusSignal: string | null
  ): Promise<void> => {
    setIsDraftingEmails(true);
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

      showToast({
        title: `3 email variants ready for ${lead.fullName}`,
        description: `Drafted in ${(draftRes.data.durationMs / 1000).toFixed(1)}s ($${draftRes.data.tokenUsage.estimatedCostUsd.toFixed(4)} · ${selectedTone} tone).`,
        variant: 'success',
      });
    } finally {
      setIsDraftingEmails(false);
    }
  };

  const executeFullPipeline = async (
    lead: LeadInput,
    forceRefresh: boolean
  ): Promise<string | null> => {
    setIsExtractingDossier(true);
    setSecurityAlert(null);
    setDraftError(null);
    setDraftsResult(null);
    setFocusSignal(null);

    let extractedData: DossierRunResult | null = null;
    let normalizedLead: LeadInput = lead;

    try {
      const normalizedKeyPart = lead.companyDomain
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9.-]/g, '_')
        .slice(0, 64);
      const idempotencyKey = `dossier:${normalizedKeyPart}:${forceRefresh ? 'refresh' : 'std'}:${Date.now()}`;

      const result = await runResearchDossierApi(
        {
          fullName: lead.fullName,
          role: lead.roleTitle,
          companyName: lead.companyName,
          companyDomain: lead.companyDomain,
          forceRefresh,
        },
        idempotencyKey
      );

      if (!result.ok) {
        setSecurityAlert(result.failure);
        return null;
      }

      extractedData = result.data;
      normalizedLead = { ...lead, companyDomain: extractedData.domain };
      setDossierResult(extractedData);
      setLastLead(normalizedLead);
      void onRefreshMetrics();

      const signalCount = extractedData.dossier.signals.length;
      const confidencePct = Math.round(extractedData.dossier.confidenceScore * 100);

      showToast({
        title: `Stage 1 dossier ready for ${lead.companyName}`,
        description: `Extracted ${signalCount} cited ${
          signalCount === 1 ? 'signal' : 'signals'
        } (${confidencePct}% confidence). Drafting 3 variants...`,
        variant: 'info',
      });
    } finally {
      setIsExtractingDossier(false);
    }

    // Immediately chain Stage 2 Multi-Variant Drafting using persisted leadId (zero re-scraping)
    if (extractedData) {
      await executeStage2Drafting(extractedData.leadId, normalizedLead, tone, null);
      return extractedData.domain;
    }

    return null;
  };

  const handleRunPipeline = async (lead: LeadInput): Promise<string | null> => {
    return executeFullPipeline(lead, false);
  };

  const handleForceRefresh = () => {
    if (!lastLead || isExtractingDossier || isDraftingEmails) return;
    void executeFullPipeline(lastLead, true);
  };

  const handleRegenerateDrafts = (
    nextTone: EmailTone = tone,
    nextFocusSignal: string | null = focusSignal
  ) => {
    if (!dossierResult || !lastLead || isExtractingDossier || isDraftingEmails) return;
    void executeStage2Drafting(dossierResult.leadId, lastLead, nextTone, nextFocusSignal);
  };

  const handleFocusSignal = (signalTitle: string) => {
    if (!dossierResult || !lastLead || isExtractingDossier || isDraftingEmails) return;
    setFocusSignal(signalTitle);
    void executeStage2Drafting(dossierResult.leadId, lastLead, tone, signalTitle);
  };

  const handleClearFocusSignal = () => {
    setFocusSignal(null);
    if (dossierResult && lastLead && !isExtractingDossier && !isDraftingEmails) {
      void executeStage2Drafting(dossierResult.leadId, lastLead, tone, null);
    }
  };

  const isPipelineBusy = isExtractingDossier || isDraftingEmails;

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
        isValidatingDomain={isPipelineBusy}
        securityAlert={securityAlert}
        onDismissSecurityAlert={() => setSecurityAlert(null)}
        onRunPipeline={handleRunPipeline}
      />

      {/* Bottom Two-Column Layout: 5 cols Dossier + 7 cols Personalized Email Drafts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5">
          <ResearchDossierPanel
            dossierResult={dossierResult}
            isLoading={isExtractingDossier}
            onForceRefresh={handleForceRefresh}
            activeFocusSignal={focusSignal}
            onFocusSignal={handleFocusSignal}
            isDrafting={isDraftingEmails}
          />
        </div>
        <div className="lg:col-span-7">
          <EmailDraftsPanel
            dossierResult={dossierResult}
            draftsResult={draftsResult}
            isExtractingDossier={isExtractingDossier}
            isDrafting={isDraftingEmails}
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
