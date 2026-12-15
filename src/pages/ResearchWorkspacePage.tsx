import { DossierEmptyState } from '../components/DossierEmptyState';
import { DraftsEmptyState } from '../components/DraftsEmptyState';
import { ProspectForm } from '../components/ProspectForm';
import { useSenderProfiles } from '../context/SenderProfilesContext';
import { useToast } from '../context/ToastContext';
import type { LeadInput } from '../types/signalreach';

export function ResearchWorkspacePage() {
  const { profiles, defaultProfile, loading } = useSenderProfiles();
  const { showToast } = useToast();

  const handleRunPipeline = (lead: LeadInput) => {
    showToast({
      title: 'Pipeline ready to be connected in Phase 8',
      description: `Validated prospect input for ${lead.fullName} at ${lead.companyName} (${lead.companyDomain}).`,
      variant: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Research Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Research a target account, verify public buying signals, and generate citation-backed
            first-touch emails.
          </p>
        </div>
      </div>

      {/* Top Card: Prospect & Value Proposition Form */}
      <ProspectForm
        profiles={profiles}
        defaultProfile={defaultProfile}
        profilesLoading={loading}
        onRunPipeline={handleRunPipeline}
      />

      {/* Bottom Two-Column Preview Layout: 5 cols Dossier + 7 cols Drafts & QA Gate */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5">
          <DossierEmptyState />
        </div>
        <div className="lg:col-span-7">
          <DraftsEmptyState />
        </div>
      </div>
    </div>
  );
}
