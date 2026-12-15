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
    'w-full rounded-lg border-2 bg-[#FAF9F5] dark:bg-[#111111] px-3.5 py-2.5 text-sm font-medium text-black dark:text-white placeholder:text-neutral-500 transition-colors focus:outline-none focus:bg-white dark:focus:bg-[#161616] focus:ring-2 focus:ring-[#2563EB]';

  const borderFor = (key: keyof SenderProfileDraft) =>
    errors[key] ? 'border-red-600 dark:border-red-400' : 'border-black dark:border-white/85';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-drawer-title"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[1px]"
        onClick={() => !submitting && onClose()}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-lg h-full flex flex-col bg-white dark:bg-[#1C1C1C] border-l-2 border-black dark:border-white shadow-[-6px_0px_0px_#000000]">
        <div className="px-6 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              id="profile-drawer-title"
              className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.08em] text-black dark:text-white"
            >
              {editingProfile ? 'Edit Sender Profile' : 'New Sender Profile'}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Define reusable positioning, social proof, and default CTA for your outreach runs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close drawer"
            className="neo-btn-secondary inline-flex items-center justify-center w-8 h-8 rounded-lg disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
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
                <p className="mt-1 text-xs font-bold text-red-600 dark:text-red-400">
                  {errors.profileName}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-company"
                  className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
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
                  <p className="mt-1 text-xs font-bold text-red-600 dark:text-red-400">
                    {errors.companyName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="profile-persona"
                  className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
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
                  <p className="mt-1 text-xs font-bold text-red-600 dark:text-red-400">
                    {errors.targetPersona}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="profile-value-prop"
                  className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white"
                >
                  Value Proposition
                </label>
                <span className="text-[11px] font-mono font-bold tabular-nums text-neutral-500 dark:text-neutral-400">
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
                <p className="mt-1 text-xs font-bold text-red-600 dark:text-red-400">
                  {errors.valueProposition}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="profile-proof"
                  className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white"
                >
                  Case Study / Social Proof
                </label>
                <span className="text-[11px] font-mono font-bold tabular-nums text-neutral-500 dark:text-neutral-400">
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
                <p className="mt-1 text-xs font-bold text-red-600 dark:text-red-400">
                  {errors.caseStudyProof}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-cta"
                className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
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
                <p className="mt-1 text-xs font-bold text-red-600 dark:text-red-400">
                  {errors.defaultCta}
                </p>
              )}
            </div>

            <div className="pt-2">
              <label className="flex items-start gap-3 rounded-lg border-2 border-black dark:border-white/80 bg-[#FAF9F5] dark:bg-[#111111] p-3.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draft.isDefault}
                  onChange={(e) => updateField('isDefault', e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-2 border-black accent-[#2563EB]"
                />
                <span>
                  <span className="block font-display text-xs font-bold uppercase tracking-wide text-black dark:text-white">
                    Set as Default Profile
                  </span>
                  <span className="block mt-0.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Automatically pre-fills Value Proposition and Preferred CTA in the Research
                    Workspace.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="px-6 py-4 border-t-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="neo-btn-secondary px-4 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wide disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="neo-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg disabled:opacity-60 font-display text-xs font-bold uppercase tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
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
