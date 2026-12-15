import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { DomainValidationFailure } from '../services/apiClient';
import type { LeadInput, SenderProfile } from '../types/signalreach';

interface ProspectFormProps {
  profiles: SenderProfile[];
  defaultProfile: SenderProfile | null;
  selectedProfileId: string;
  onSelectProfile: (profileId: string) => void;
  profilesLoading: boolean;
  isValidatingDomain: boolean;
  securityAlert: DomainValidationFailure | null;
  onDismissSecurityAlert: () => void;
  onRunPipeline: (lead: LeadInput) => Promise<string | null>;
  externalLead?: { lead: LeadInput; nonce: number } | null;
}

type FormErrors = Partial<Record<keyof LeadInput, string>>;

const DEFAULT_CTA = 'Open to a 10-minute walkthrough next week?';

const INITIAL_FORM: LeadInput = {
  fullName: '',
  roleTitle: '',
  companyName: '',
  companyDomain: '',
  valueProposition: '',
  preferredCta: DEFAULT_CTA,
  senderProfileId: undefined,
};

const SAMPLE_PROSPECT = {
  fullName: 'Elena Rostova',
  roleTitle: 'VP of Engineering',
  companyName: 'Linear',
  companyDomain: 'linear.app',
  fallbackValueProp:
    'We help high-velocity engineering teams cut CI/CD flakiness by 62% and automate release readiness checks without slowing down weekly shipping cadences.',
};

export function ProspectForm({
  profiles,
  defaultProfile,
  selectedProfileId,
  onSelectProfile,
  profilesLoading,
  isValidatingDomain,
  securityAlert,
  onDismissSecurityAlert,
  onRunPipeline,
  externalLead = null,
}: ProspectFormProps) {
  const [form, setForm] = useState<LeadInput>(INITIAL_FORM);
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    if (!externalLead) return;
    setForm((prev) => ({
      ...prev,
      fullName: externalLead.lead.fullName,
      roleTitle: externalLead.lead.roleTitle,
      companyName: externalLead.lead.companyName,
      companyDomain: externalLead.lead.companyDomain,
      valueProposition: externalLead.lead.valueProposition || prev.valueProposition,
      preferredCta: externalLead.lead.preferredCta || prev.preferredCta,
    }));
    setErrors({});
  }, [externalLead]);

  // Sync form positioning fields whenever the active selectedProfileId changes (from Header or Form)
  const lastAppliedProfileKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (profilesLoading) return;

    const chosen = profiles.find((p) => p.id === selectedProfileId) ?? null;
    if (!chosen) {
      if (lastAppliedProfileKeyRef.current !== null && selectedProfileId === '') {
        lastAppliedProfileKeyRef.current = null;
        setForm((prev) => ({ ...prev, senderProfileId: undefined }));
      }
      return;
    }

    const profileKey = `${chosen.userId}:${chosen.id}:${chosen.updatedAt}`;
    if (lastAppliedProfileKeyRef.current !== profileKey) {
      lastAppliedProfileKeyRef.current = profileKey;
      setForm((prev) => ({
        ...prev,
        valueProposition: chosen.valueProposition,
        preferredCta: chosen.defaultCta,
        senderProfileId: chosen.id,
      }));
      setErrors((prev) => {
        const next = { ...prev };
        delete next.valueProposition;
        delete next.preferredCta;
        return next;
      });
    }
  }, [profiles, profilesLoading, selectedProfileId]);

  const handleProfileChange = (nextProfileId: string) => {
    onSelectProfile(nextProfileId);
    const chosen = profiles.find((p) => p.id === nextProfileId);
    if (!chosen) {
      setForm((prev) => ({ ...prev, senderProfileId: undefined }));
      return;
    }

    lastAppliedProfileKeyRef.current = `${chosen.userId}:${chosen.id}:${chosen.updatedAt}`;
    setForm((prev) => ({
      ...prev,
      valueProposition: chosen.valueProposition,
      preferredCta: chosen.defaultCta,
      senderProfileId: chosen.id,
    }));

    setErrors((prev) => {
      const next = { ...prev };
      delete next.valueProposition;
      delete next.preferredCta;
      return next;
    });
  };

  const updateField = <K extends keyof LeadInput>(key: K, value: LeadInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'companyDomain' && securityAlert) {
      onDismissSecurityAlert();
    }
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const validate = (): FormErrors => {
    const nextErrors: FormErrors = {};

    if (!form.fullName.trim()) {
      nextErrors.fullName = 'Enter the prospect’s full name.';
    }
    if (!form.roleTitle.trim()) {
      nextErrors.roleTitle = 'Enter the prospect’s role or title.';
    }
    if (!form.companyName.trim()) {
      nextErrors.companyName = 'Enter the target company name.';
    }
    if (!form.companyDomain.trim()) {
      nextErrors.companyDomain = 'Enter a company domain (e.g. linear.app).';
    }
    if (!form.valueProposition.trim()) {
      nextErrors.valueProposition = 'Describe your product value proposition.';
    } else if (form.valueProposition.trim().length < 15) {
      nextErrors.valueProposition =
        'Add a bit more detail (at least 15 characters) for personalization.';
    }
    if (!form.preferredCta.trim()) {
      nextErrors.preferredCta = 'Specify a preferred call to action.';
    }

    return nextErrors;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const payload: LeadInput = {
      ...form,
      fullName: form.fullName.trim(),
      roleTitle: form.roleTitle.trim(),
      companyName: form.companyName.trim(),
      companyDomain: form.companyDomain.trim(),
      valueProposition: form.valueProposition.trim(),
      preferredCta: form.preferredCta.trim(),
      senderProfileId: selectedProfileId || undefined,
    };

    setErrors({});
    const sanitizedDomain = await onRunPipeline(payload);
    if (sanitizedDomain) {
      setForm((prev) => ({ ...prev, companyDomain: sanitizedDomain }));
    }
  };

  const handleFillSample = () => {
    onDismissSecurityAlert();
    setForm((prev) => ({
      ...prev,
      fullName: SAMPLE_PROSPECT.fullName,
      roleTitle: SAMPLE_PROSPECT.roleTitle,
      companyName: SAMPLE_PROSPECT.companyName,
      companyDomain: SAMPLE_PROSPECT.companyDomain,
      valueProposition: prev.valueProposition.trim()
        ? prev.valueProposition
        : SAMPLE_PROSPECT.fallbackValueProp,
      preferredCta: prev.preferredCta.trim() ? prev.preferredCta : DEFAULT_CTA,
    }));
    setErrors({});
  };

  const handleReset = () => {
    onDismissSecurityAlert();
    const activeProfile = profiles.find((p) => p.id === selectedProfileId) ?? defaultProfile;
    setForm({
      ...INITIAL_FORM,
      valueProposition: activeProfile ? activeProfile.valueProposition : '',
      preferredCta: activeProfile ? activeProfile.defaultCta : DEFAULT_CTA,
      senderProfileId: activeProfile?.id,
    });
    setErrors({});
  };

  const baseInputClasses =
    'w-full rounded-lg border-2 bg-[#FAF9F5] dark:bg-[#111111] px-3.5 py-2.5 text-sm font-medium text-black dark:text-white placeholder:text-neutral-500 dark:placeholder:text-neutral-500 transition-colors focus:outline-none focus:bg-white dark:focus:bg-[#161616] focus:ring-2 focus:ring-[#2563EB]';

  const getFieldBorder = (field: keyof LeadInput) =>
    errors[field] || (field === 'companyDomain' && securityAlert)
      ? 'border-red-600 dark:border-red-400'
      : 'border-black dark:border-white/85';

  return (
    <section aria-labelledby="prospect-form-heading" className="neo-card overflow-hidden">
      <div className="px-5 sm:px-6 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="prospect-form-heading"
            className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.08em] text-black dark:text-white"
          >
            Prospect &amp; Value Proposition
          </h2>
          <p className="mt-0.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
            Provide prospect details and positioning to ground research signals and outreach drafts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Load Sender Profile Dropdown */}
          <div className="relative flex items-center">
            <label htmlFor="load-sender-profile" className="sr-only">
              Load Sender Profile
            </label>
            <select
              id="load-sender-profile"
              value={selectedProfileId}
              disabled={profilesLoading || profiles.length === 0 || isValidatingDomain}
              onChange={(e) => handleProfileChange(e.target.value)}
              className="appearance-none h-9 pl-3 pr-8 rounded-lg border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] text-xs font-bold text-black dark:text-white shadow-[2px_2px_0px_#000000] dark:shadow-[2px_2px_0px_#FACC15] transition-colors focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60 max-w-[230px] truncate cursor-pointer"
            >
              {profilesLoading ? (
                <option value="">Loading profiles...</option>
              ) : profiles.length === 0 ? (
                <option value="">Load Sender Profile (None)</option>
              ) : (
                <>
                  <option value="">Load Sender Profile...</option>
                  {profiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.profileName}
                      {profile.isDefault ? ' (Default)' : ''}
                    </option>
                  ))}
                </>
              )}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-black dark:text-white absolute right-2.5 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={handleFillSample}
            disabled={isValidatingDomain}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border-2 border-black dark:border-white bg-[#FACC15] text-black font-bold text-xs uppercase tracking-wide shadow-[2px_2px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none hover:bg-[#EAB308] disabled:opacity-60 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load Sample</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            disabled={isValidatingDomain}
            className="neo-btn-secondary inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="p-5 sm:p-6 space-y-5">
        {/* Inline Security Alert Banner when Domain is Blocked */}
        {securityAlert && (
          <div
            role="alert"
            className="rounded-lg border-2 border-black dark:border-red-400 bg-[#FEE2E2] dark:bg-red-950/80 px-4 py-3.5 shadow-[3px_3px_0px_#000000] flex items-start gap-3"
          >
            <ShieldAlert
              className="w-5 h-5 mt-0.5 shrink-0 text-red-700 dark:text-red-300"
              aria-hidden="true"
            />
            <div className="flex-1 min-w-0">
              <p className="font-display text-sm font-bold uppercase tracking-wide text-red-950 dark:text-red-200">
                Domain Rejected by Security Guard
              </p>
              <p className="mt-1 text-xs font-medium text-red-900 dark:text-red-200/95 leading-relaxed">
                {securityAlert.error}
              </p>
              {(securityAlert.code || securityAlert.correlationId) && (
                <p className="mt-1.5 text-[11px] font-mono tabular-nums font-bold text-red-800 dark:text-red-300/80">
                  {securityAlert.code ? `REASON: ${securityAlert.code}` : ''}
                  {securityAlert.code && securityAlert.correlationId ? ' · ' : ''}
                  {securityAlert.correlationId ? `REQ: ${securityAlert.correlationId}` : ''}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onDismissSecurityAlert}
              aria-label="Dismiss security alert"
              className="p-1 -m-1 rounded-md text-red-900 dark:text-red-200 hover:bg-black/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Prospect Identity Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="lead-full-name"
              className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
            >
              Lead Full Name
            </label>
            <input
              id="lead-full-name"
              type="text"
              value={form.fullName}
              onChange={(e) => updateField('fullName', e.target.value)}
              placeholder="e.g., Elena Rostova"
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'lead-full-name-error' : undefined}
              className={`${baseInputClasses} ${getFieldBorder('fullName')}`}
            />
            {errors.fullName && (
              <p
                id="lead-full-name-error"
                className="mt-1.5 text-xs font-bold text-red-600 dark:text-red-400"
              >
                {errors.fullName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="lead-role-title"
              className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
            >
              Role / Title
            </label>
            <input
              id="lead-role-title"
              type="text"
              value={form.roleTitle}
              onChange={(e) => updateField('roleTitle', e.target.value)}
              placeholder="e.g., VP of Engineering"
              aria-invalid={Boolean(errors.roleTitle)}
              aria-describedby={errors.roleTitle ? 'lead-role-title-error' : undefined}
              className={`${baseInputClasses} ${getFieldBorder('roleTitle')}`}
            />
            {errors.roleTitle && (
              <p
                id="lead-role-title-error"
                className="mt-1.5 text-xs font-bold text-red-600 dark:text-red-400"
              >
                {errors.roleTitle}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="lead-company-name"
              className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
            >
              Company Name
            </label>
            <input
              id="lead-company-name"
              type="text"
              value={form.companyName}
              onChange={(e) => updateField('companyName', e.target.value)}
              placeholder="e.g., Linear"
              aria-invalid={Boolean(errors.companyName)}
              aria-describedby={errors.companyName ? 'lead-company-name-error' : undefined}
              className={`${baseInputClasses} ${getFieldBorder('companyName')}`}
            />
            {errors.companyName && (
              <p
                id="lead-company-name-error"
                className="mt-1.5 text-xs font-bold text-red-600 dark:text-red-400"
              >
                {errors.companyName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="lead-company-domain"
              className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
            >
              Company Domain
            </label>
            <input
              id="lead-company-domain"
              type="text"
              value={form.companyDomain}
              onChange={(e) => updateField('companyDomain', e.target.value)}
              placeholder="e.g., linear.app"
              aria-invalid={Boolean(errors.companyDomain || securityAlert)}
              aria-describedby={errors.companyDomain ? 'lead-company-domain-error' : undefined}
              className={`${baseInputClasses} font-mono text-[13px] ${getFieldBorder(
                'companyDomain'
              )}`}
            />
            {errors.companyDomain && (
              <p
                id="lead-company-domain-error"
                className="mt-1.5 text-xs font-bold text-red-600 dark:text-red-400"
              >
                {errors.companyDomain}
              </p>
            )}
          </div>
        </div>

        {/* Positioning & CTA Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7">
            <label
              htmlFor="sender-value-prop"
              className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
            >
              Sender Value Proposition
            </label>
            <textarea
              id="sender-value-prop"
              rows={3}
              value={form.valueProposition}
              onChange={(e) => updateField('valueProposition', e.target.value)}
              placeholder="Explain what your product solves, for whom, and one concrete outcome or proof point..."
              aria-invalid={Boolean(errors.valueProposition)}
              aria-describedby={errors.valueProposition ? 'sender-value-prop-error' : undefined}
              className={`${baseInputClasses} resize-y min-h-[90px] ${getFieldBorder(
                'valueProposition'
              )}`}
            />
            {errors.valueProposition && (
              <p
                id="sender-value-prop-error"
                className="mt-1.5 text-xs font-bold text-red-600 dark:text-red-400"
              >
                {errors.valueProposition}
              </p>
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-4 h-full">
            <div>
              <label
                htmlFor="preferred-cta"
                className="block font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5"
              >
                Preferred CTA
              </label>
              <input
                id="preferred-cta"
                type="text"
                value={form.preferredCta}
                onChange={(e) => updateField('preferredCta', e.target.value)}
                placeholder={DEFAULT_CTA}
                aria-invalid={Boolean(errors.preferredCta)}
                aria-describedby={errors.preferredCta ? 'preferred-cta-error' : undefined}
                className={`${baseInputClasses} ${getFieldBorder('preferredCta')}`}
              />
              {errors.preferredCta && (
                <p
                  id="preferred-cta-error"
                  className="mt-1.5 text-xs font-bold text-red-600 dark:text-red-400"
                >
                  {errors.preferredCta}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="submit"
                disabled={isValidatingDomain}
                className="neo-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg disabled:opacity-65 font-display text-xs sm:text-sm font-bold uppercase tracking-[0.06em] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
              >
                {isValidatingDomain ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Extracting Verified Dossier...</span>
                  </>
                ) : (
                  <>
                    <span>Run Research Pipeline</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </form>
    </section>
  );
}
