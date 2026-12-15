import { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  HardDrive,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  UserSquare2,
} from 'lucide-react';
import { SenderProfileDrawer } from '../components/SenderProfileDrawer';
import { useAuth } from '../context/AuthContext';
import { useSenderProfiles } from '../context/SenderProfilesContext';
import { useToast } from '../context/ToastContext';
import type { SenderProfile, SenderProfileDraft } from '../types/signalreach';

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Just now';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function SenderProfilesPage() {
  const { user, openAuthModal } = useAuth();
  const {
    profiles,
    loading,
    mutating,
    storageBackend,
    createProfile,
    updateProfile,
    deleteProfile,
    setDefaultProfile,
  } = useSenderProfiles();
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<SenderProfile | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.profileName.toLowerCase().includes(q) ||
        p.companyName.toLowerCase().includes(q) ||
        p.targetPersona.toLowerCase().includes(q) ||
        p.valueProposition.toLowerCase().includes(q)
    );
  }, [profiles, searchQuery]);

  const handleOpenCreate = () => {
    setEditingProfile(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (profile: SenderProfile) => {
    setEditingProfile(profile);
    setConfirmDeleteId(null);
    setDrawerOpen(true);
  };

  const handleSave = async (draft: SenderProfileDraft, editingId: string | null) => {
    try {
      if (editingId) {
        await updateProfile(editingId, draft);
        showToast({
          title: 'Sender profile updated',
          description: `Saved changes to "${draft.profileName.trim()}".`,
          variant: 'success',
        });
      } else {
        await createProfile(draft);
        showToast({
          title: 'Sender profile created',
          description: `"${draft.profileName.trim()}" is now available in the Research Workspace.`,
          variant: 'success',
        });
      }
      setDrawerOpen(false);
      setEditingProfile(null);
    } catch {
      showToast({
        title: 'Unable to save profile',
        description: 'Check your connection or sign-in status and try again.',
        variant: 'warning',
      });
    }
  };

  const handleSetDefault = async (profile: SenderProfile) => {
    if (profile.isDefault) return;
    try {
      await setDefaultProfile(profile.id);
      showToast({
        title: 'Default profile updated',
        description: `"${profile.profileName}" will now pre-fill the Research Workspace.`,
        variant: 'success',
      });
    } catch {
      showToast({
        title: 'Unable to update default profile',
        description: 'Please try again.',
        variant: 'warning',
      });
    }
  };

  const handleConfirmDelete = async (profile: SenderProfile) => {
    try {
      await deleteProfile(profile.id);
      setConfirmDeleteId(null);
      showToast({
        title: 'Sender profile deleted',
        description: `Removed "${profile.profileName}".`,
        variant: 'info',
      });
    } catch {
      showToast({
        title: 'Unable to delete profile',
        description: 'Please try again.',
        variant: 'warning',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Sender Profiles
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Create and manage reusable value propositions, verified case study proof, and default
            CTAs.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mr-1">
            {storageBackend === 'firestore' ? (
              <>
                <Cloud
                  className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>Synced to Firestore</span>
              </>
            ) : (
              <>
                <HardDrive
                  className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400"
                  aria-hidden="true"
                />
                <span>Stored locally</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Sender Profile</span>
          </button>
        </div>
      </div>

      {/* Subtle Cloud Sync Callout when Signed Out */}
      {!user && (
        <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/60 dark:bg-indigo-500/8 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            You are editing profiles in local browser storage. Sign in with Google to sync your
            sender profiles privately across devices via Firestore.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-[#131B31] border border-slate-200 dark:border-[#232F4D] text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-slate-50 dark:hover:bg-[#192340] transition-colors whitespace-nowrap shrink-0"
          >
            Sign In to Sync
          </button>
        </div>
      )}

      {/* Search & Count Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter profiles by name or persona..."
            aria-label="Filter sender profiles"
            className="w-full rounded-lg border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] pl-9 pr-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
          />
        </div>

        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {filteredProfiles.length} of {profiles.length} profile
          {profiles.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] p-6 space-y-4 animate-pulse"
            >
              <div className="h-5 w-48 rounded bg-slate-200 dark:bg-[#232F4D]" />
              <div className="h-3 w-64 rounded bg-slate-100 dark:bg-[#192340]" />
              <div className="h-14 w-full rounded bg-slate-100 dark:bg-[#192340]" />
              <div className="h-4 w-56 rounded bg-slate-100 dark:bg-[#192340]" />
            </div>
          ))}
        </div>
      ) : filteredProfiles.length === 0 ? (
        <section className="rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] p-10 text-center">
          <div className="mx-auto w-11 h-11 rounded-lg bg-indigo-50 dark:bg-indigo-500/12 border border-indigo-200/70 dark:border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <UserSquare2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {profiles.length === 0 ? 'No sender profiles yet' : 'No matching profiles'}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
            {profiles.length === 0
              ? 'Create your first sender profile to pre-fill value propositions and CTAs across the Research Workspace.'
              : 'Try adjusting your search query or create a new profile for this motion.'}
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create Sender Profile</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredProfiles.map((profile) => {
            const isDeletingThis = confirmDeleteId === profile.id;

            return (
              <article
                key={profile.id}
                className="flex flex-col rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] transition-colors"
              >
                {/* Card Header */}
                <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232F4D] flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {profile.profileName}
                      </h2>
                      {profile.isDefault && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>Default</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {profile.companyName}
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      {profile.targetPersona}
                    </p>
                  </div>

                  <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                    {formatRelativeDate(profile.updatedAt)}
                  </span>
                </div>

                {/* Card Body */}
                <div className="p-5 flex-1 space-y-4">
                  <div>
                    <h3 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Value Proposition
                    </h3>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {profile.valueProposition}
                    </p>
                  </div>

                  {profile.caseStudyProof && (
                    <div className="pt-3 border-t border-slate-200/80 dark:border-[#232F4D]">
                      <h3 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Case Study Proof
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {profile.caseStudyProof}
                      </p>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200/80 dark:border-[#232F4D]">
                    <h3 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Default CTA
                    </h3>
                    <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                      “{profile.defaultCta}”
                    </p>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-5 py-3 border-t border-slate-200 dark:border-[#232F4D] bg-slate-50/50 dark:bg-[#0D1326]/60 rounded-b-xl flex flex-wrap items-center justify-between gap-2">
                  {isDeletingThis ? (
                    <div className="w-full flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
                        Delete this profile?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={mutating}
                          className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#192340] transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleConfirmDelete(profile)}
                          disabled={mutating}
                          className="px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors disabled:opacity-50"
                        >
                          Confirm Delete
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        {!profile.isDefault && (
                          <button
                            type="button"
                            onClick={() => void handleSetDefault(profile)}
                            disabled={mutating}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors disabled:opacity-50 whitespace-nowrap"
                          >
                            <Star className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Set as Default</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(profile)}
                          disabled={mutating}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#192340] transition-colors disabled:opacity-50"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(profile.id)}
                          disabled={mutating}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <SenderProfileDrawer
        open={drawerOpen}
        editingProfile={editingProfile}
        submitting={mutating}
        onClose={() => {
          setDrawerOpen(false);
          setEditingProfile(null);
        }}
        onSave={handleSave}
      />
    </div>
  );
}
