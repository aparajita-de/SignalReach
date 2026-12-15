import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Play, RotateCcw, Sparkles } from 'lucide-react';
import type { LeadInput, SenderProfile } from '../types/signalreach';

interface ProspectFormProps {
  profiles: SenderProfile[];
  defaultProfile: SenderProfile | null;
  profilesLoading: boolean;
  onRunPipeline: (lead: LeadInput) => void;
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

const DOMAIN_REGEX = /^(?:https?:\/\/)?(?:www\.)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/.*)?$/;

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .toLowerCase();
}

export function ProspectForm({
  profiles,
  defaultProfile,
  profilesLoading,
  onRunPipeline,
}: ProspectFormProps) {
  const [form, setForm] = useState<LeadInput>(INITIAL_FORM);
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [errors, setErrors] = useState<FormErrors>({});

  // Track which default profile ID we last auto-applied so manual edits aren't overwritten
  const lastAutoAppliedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (profilesLoading) return;

    if (!defaultProfile) {
      if (selectedProfileId && !profiles.some((p) => p.id === selectedProfileId)) {
        setSelectedProfileId('');
      }
      return;
    }

    const defaultKey = `${defaultProfile.userId}:${defaultProfile.id}`;
    const selectedStillExists = profiles.some((p) => p.id === selectedProfileId);

    if (lastAutoAppliedKeyRef.current !== defaultKey || !selectedStillExists) {
      lastAutoAppliedKeyRef.current = defaultKey;
      setSelectedProfileId(defaultProfile.id);
      setForm((prev) => ({
        ...prev,
        valueProposition: defaultProfile.valueProposition,
        preferredCta: defaultProfile.defaultCta,
        senderProfileId: defaultProfile.id,
      }));
      setErrors((prev) => {
        const next = { ...prev };
        delete next.valueProposition;
        delete next.preferredCta;
        return next;
      });
    }
  }, [defaultProfile, profiles, profilesLoading, selectedProfileId]);

  const handleProfileChange = (nextProfileId: string) => {
    setSelectedProfileId(nextProfileId);
    const chosen = profiles.find((p) => p.id === nextProfileId);

    if (!chosen) {
      setForm((prev) => ({ ...prev, senderProfileId: undefined }));
      return;
    }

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
    } else if (!DOMAIN_REGEX.test(form.companyDomain.trim())) {
      nextErrors.companyDomain = 'Enter a valid domain format like linear.app.';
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

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const cleanedDomain = normalizeDomain(form.companyDomain);
    const payload: LeadInput = {
      ...form,
      fullName: form.fullName.trim(),
      roleTitle: form.roleTitle.trim(),
      companyName: form.companyName.trim(),
      companyDomain: cleanedDomain,
      valueProposition: form.valueProposition.trim(),
      preferredCta: form.preferredCta.trim(),
      senderProfileId: selectedProfileId || undefined,
    };

    setForm(payload);
    setErrors({});
    onRunPipeline(payload);
  };

  const handleFillSample = () => {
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
    'w-full rounded-lg border bg-slate-50/70 dark:bg-[#0B1020] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 dark:focus:border-indigo-400';

  const getFieldBorder = (field: keyof LeadInput) =>
    errors[field]
      ? 'border-rose-500 dark:border-rose-500/80'
      : 'border-slate-200 dark:border-[#232F4D] hover:border-slate-300 dark:hover:border-slate-600';

  return (
    <section
      aria-labelledby="prospect-form-heading"
      className="rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31]"
    >
      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#232F4D] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="prospect-form-heading"
            className="text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            Prospect &amp; Value Proposition
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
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
              disabled={profilesLoading || profiles.length === 0}
              onChange={(e) => handleProfileChange(e.target.value)}
              className="appearance-none h-8 pl-3 pr-8 rounded-lg border border-slate-200 dark:border-[#232F4D] bg-slate-50 dark:bg-[#0B1020] text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 disabled:opacity-60 max-w-[230px] truncate"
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
              className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={handleFillSample}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load Sample</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#192340] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="p-5 sm:p-6 space-y-5">
        {/* Prospect Identity Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="lead-full-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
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
                className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
              >
                {errors.fullName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="lead-role-title"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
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
                className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
              >
                {errors.roleTitle}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="lead-company-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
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
                className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
              >
                {errors.companyName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="lead-company-domain"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Company Domain
            </label>
            <input
              id="lead-company-domain"
              type="text"
              value={form.companyDomain}
              onChange={(e) => updateField('companyDomain', e.target.value)}
              placeholder="e.g., linear.app"
              aria-invalid={Boolean(errors.companyDomain)}
              aria-describedby={errors.companyDomain ? 'lead-company-domain-error' : undefined}
              className={`${baseInputClasses} font-mono text-[13px] ${getFieldBorder(
                'companyDomain'
              )}`}
            />
            {errors.companyDomain && (
              <p
                id="lead-company-domain-error"
                className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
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
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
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
              className={`${baseInputClasses} resize-y min-h-[86px] ${getFieldBorder(
                'valueProposition'
              )}`}
            />
            {errors.valueProposition && (
              <p
                id="sender-value-prop-error"
                className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
              >
                {errors.valueProposition}
              </p>
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-4 h-full">
            <div>
              <label
                htmlFor="preferred-cta"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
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
                  className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
                >
                  {errors.preferredCta}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="submit"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#131B31]"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Run Research Pipeline</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </section>
  );
}
