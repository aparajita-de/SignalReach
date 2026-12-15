import React, { useEffect, useState } from 'react';
import { Loader2, Save, X } from 'lucide-react';
import {
  PROFILE_CONSTRAINTS,
  type SenderProfile,
  type SenderProfileDraft,
} from '../types/signalreach';

interface SenderProfileDrawerProps {
  open: boolean;
  editingProfile: SenderProfile | null;
  submitting: boolean;
  onClose: () => void;
  onSave: (draft: SenderProfileDraft, editingId: string | null) => Promise<void>;
}

type DraftErrors = Partial<Record<keyof SenderProfileDraft, string>>;

const EMPTY_DRAFT: SenderProfileDraft = {
  profileName: '',
  companyName: '',
  targetPersona: '',
  valueProposition: '',
  caseStudyProof: '',
  defaultCta: 'Open to a 10-minute walkthrough next week?',
  isDefault: false,
};

export function SenderProfileDrawer({
  open,
  editingProfile,
  submitting,
  onClose,
  onSave,
}: SenderProfileDrawerProps) {
  const [draft, setDraft] = useState<SenderProfileDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<DraftErrors>({});

  useEffect(() => {
    if (!open) return;
    if (editingProfile) {
      setDraft({
        profileName: editingProfile.profileName,
        companyName: editingProfile.companyName,
        targetPersona: editingProfile.targetPersona,
        valueProposition: editingProfile.valueProposition,
        caseStudyProof: editingProfile.caseStudyProof,
        defaultCta: editingProfile.defaultCta,
        isDefault: editingProfile.isDefault,
      });
    } else {
      setDraft(EMPTY_DRAFT);
    }
    setErrors({});
  }, [open, editingProfile]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open) {
    return null;
  }

  const updateField = <K extends keyof SenderProfileDraft>(
    key: K,
    value: SenderProfileDraft[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const validate = (): DraftErrors => {
    const next: DraftErrors = {};
    if (!draft.profileName.trim()) {
      next.profileName = 'Enter a profile name (e.g., Enterprise DevTools Pitch).';
    } else if (draft.profileName.trim().length > PROFILE_CONSTRAINTS.profileNameMaxLength) {
      next.profileName = `Keep under ${PROFILE_CONSTRAINTS.profileNameMaxLength} characters.`;
    }

    if (!draft.companyName.trim()) {
      next.companyName = 'Enter your company name.';
    } else if (draft.companyName.trim().length > PROFILE_CONSTRAINTS.companyNameMaxLength) {
      next.companyName = `Keep under ${PROFILE_CONSTRAINTS.companyNameMaxLength} characters.`;
    }

    if (!draft.targetPersona.trim()) {
      next.targetPersona = 'Specify the target buyer persona or title.';
    } else if (draft.targetPersona.trim().length > PROFILE_CONSTRAINTS.targetPersonaMaxLength) {
      next.targetPersona = `Keep under ${PROFILE_CONSTRAINTS.targetPersonaMaxLength} characters.`;
    }

    if (draft.valueProposition.trim().length < PROFILE_CONSTRAINTS.valuePropositionMinLength) {
      next.valueProposition = `Enter at least ${PROFILE_CONSTRAINTS.valuePropositionMinLength} characters describing your value proposition.`;
    } else if (
      draft.valueProposition.trim().length > PROFILE_CONSTRAINTS.valuePropositionMaxLength
    ) {
      next.valueProposition = `Keep under ${PROFILE_CONSTRAINTS.valuePropositionMaxLength} characters.`;
    }

    if (draft.caseStudyProof.trim().length > PROFILE_CONSTRAINTS.caseStudyProofMaxLength) {
      next.caseStudyProof = `Keep under ${PROFILE_CONSTRAINTS.caseStudyProofMaxLength} characters.`;
    }

    if (!draft.defaultCta.trim()) {
      next.defaultCta = 'Provide a default call to action.';
    } else if (draft.defaultCta.trim().length > PROFILE_CONSTRAINTS.defaultCtaMaxLength) {
      next.defaultCta = `Keep under ${PROFILE_CONSTRAINTS.defaultCtaMaxLength} characters.`;
    }

    return next;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    await onSave(draft, editingProfile ? editingProfile.id : null);
  };

  const baseInput =
    'w-full rounded-lg border bg-slate-50/70 dark:bg-[#0B1020] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 dark:focus:border-indigo-400';

  const borderFor = (key: keyof SenderProfileDraft) =>
    errors[key]
      ? 'border-rose-500 dark:border-rose-500/80'
      : 'border-slate-200 dark:border-[#232F4D] hover:border-slate-300 dark:hover:border-slate-600';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-drawer-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={() => !submitting && onClose()}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-lg h-full flex flex-col bg-white dark:bg-[#131B31] border-l border-slate-200 dark:border-[#232F4D] shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#232F4D] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              id="profile-drawer-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {editingProfile ? 'Edit Sender Profile' : 'New Sender Profile'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Define reusable positioning, social proof, and default CTA for your outreach runs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close drawer"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#192340] transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Profile Name
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={PROFILE_CONSTRAINTS.profileNameMaxLength}
                value={draft.profileName}
                onChange={(e) => updateField('profileName', e.target.value)}
                placeholder="e.g., Enterprise DevTools Pitch"
                className={`${baseInput} ${borderFor('profileName')}`}
              />
              {errors.profileName && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.profileName}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-company"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Company Name
                </label>
                <input
                  id="profile-company"
                  type="text"
                  maxLength={PROFILE_CONSTRAINTS.companyNameMaxLength}
                  value={draft.companyName}
                  onChange={(e) => updateField('companyName', e.target.value)}
                  placeholder="e.g., VelocityCI"
                  className={`${baseInput} ${borderFor('companyName')}`}
                />
                {errors.companyName && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {errors.companyName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="profile-persona"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Target Persona
                </label>
                <input
                  id="profile-persona"
                  type="text"
                  maxLength={PROFILE_CONSTRAINTS.targetPersonaMaxLength}
                  value={draft.targetPersona}
                  onChange={(e) => updateField('targetPersona', e.target.value)}
                  placeholder="e.g., VP of Engineering"
                  className={`${baseInput} ${borderFor('targetPersona')}`}
                />
                {errors.targetPersona && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {errors.targetPersona}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="profile-value-prop"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Value Proposition
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                  {draft.valueProposition.length}/{PROFILE_CONSTRAINTS.valuePropositionMaxLength}
                </span>
              </div>
              <textarea
                id="profile-value-prop"
                rows={4}
                maxLength={PROFILE_CONSTRAINTS.valuePropositionMaxLength}
                value={draft.valueProposition}
                onChange={(e) => updateField('valueProposition', e.target.value)}
                placeholder="Describe the core problem your product eliminates and the measurable outcome..."
                className={`${baseInput} resize-y min-h-[104px] ${borderFor('valueProposition')}`}
              />
              {errors.valueProposition && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.valueProposition}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="profile-proof"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Case Study / Social Proof
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                  {draft.caseStudyProof.length}/{PROFILE_CONSTRAINTS.caseStudyProofMaxLength}
                </span>
              </div>
              <textarea
                id="profile-proof"
                rows={3}
                maxLength={PROFILE_CONSTRAINTS.caseStudyProofMaxLength}
                value={draft.caseStudyProof}
                onChange={(e) => updateField('caseStudyProof', e.target.value)}
                placeholder="1–2 sentences of verified customer social proof (metrics, timeframe, customer type)..."
                className={`${baseInput} resize-y min-h-[84px] ${borderFor('caseStudyProof')}`}
              />
              {errors.caseStudyProof && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.caseStudyProof}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-cta"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Default CTA
              </label>
              <input
                id="profile-cta"
                type="text"
                maxLength={PROFILE_CONSTRAINTS.defaultCtaMaxLength}
                value={draft.defaultCta}
                onChange={(e) => updateField('defaultCta', e.target.value)}
                placeholder="Open to a 10-minute walkthrough next week?"
                className={`${baseInput} ${borderFor('defaultCta')}`}
              />
              {errors.defaultCta && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.defaultCta}
                </p>
              )}
            </div>

            <div className="pt-2">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draft.isDefault}
                  onChange={(e) => updateField('isDefault', e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-[#2B3A61] text-indigo-600 focus:ring-indigo-500 bg-white dark:bg-[#0B1020]"
                />
                <span>
                  <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Set as Default Profile
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Automatically pre-fills Value Proposition and Preferred CTA in the Research
                    Workspace.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-slate-200 dark:border-[#232F4D] bg-slate-50/70 dark:bg-[#0D1326] flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#192340] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{editingProfile ? 'Save Changes' : 'Create Profile'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
