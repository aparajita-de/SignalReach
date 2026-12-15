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
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-black dark:text-white">
            Sender Profiles
          </h1>
          <p className="mt-1 text-sm font-medium text-neutral-700 dark:text-neutral-300">
            Create and manage reusable value propositions, verified case study proof, and default
            CTAs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-[#34D399] text-black px-3 py-1 text-[11px] font-bold uppercase tracking-wide">
            {storageBackend === 'firestore' ? (
              <>
                <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Synced · Firestore</span>
              </>
            ) : (
              <>
                <HardDrive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Stored Locally</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="neo-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-display text-xs font-bold uppercase tracking-wide whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Sender Profile</span>
          </button>
        </div>
      </div>

      {/* Cloud Sync Callout when Signed Out */}
      {!user && (
        <div className="rounded-xl border-2 border-black dark:border-white bg-[#FACC15] text-black shadow-[4px_4px_0px_#000000] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-bold leading-relaxed">
            You are editing profiles in local browser storage. Sign in with Google to sync your
            sender profiles privately across devices via Firestore.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="inline-flex items-center px-3.5 py-1.5 rounded-lg border-2 border-black bg-white text-black font-display text-xs font-bold uppercase tracking-wide shadow-[2px_2px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none hover:bg-[#FAF9F5] transition-all whitespace-nowrap shrink-0"
          >
            Sign In to Sync
          </button>
        </div>
      )}

      {/* Search & Count Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="w-4 h-4 text-black dark:text-white absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter profiles by name or persona..."
            aria-label="Filter sender profiles"
            className="w-full rounded-lg border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] pl-9 pr-3.5 py-2 text-xs font-medium text-black dark:text-white placeholder:text-neutral-500 shadow-[2px_2px_0px_#000000] dark:shadow-[2px_2px_0px_#FACC15] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <span className="px-3 py-1 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] text-xs font-mono font-bold tabular-nums text-black dark:text-white">
          {filteredProfiles.length} OF {profiles.length} PROFILE
          {profiles.length === 1 ? '' : 'S'}
        </span>
      </div>

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[0, 1].map((idx) => (
            <div key={idx} className="neo-card p-6 space-y-4 animate-pulse">
              <div className="h-5 w-48 rounded bg-neutral-200 dark:bg-[#2A2A2A]" />
              <div className="h-3 w-64 rounded bg-neutral-200 dark:bg-[#2A2A2A]" />
              <div className="h-14 w-full rounded bg-neutral-100 dark:bg-[#111111]" />
              <div className="h-4 w-56 rounded bg-neutral-100 dark:bg-[#111111]" />
            </div>
          ))}
        </div>
      ) : filteredProfiles.length === 0 ? (
        <section className="neo-card p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-[#FACC15] border-2 border-black shadow-[3px_3px_0px_#000000] flex items-center justify-center text-black">
            <UserSquare2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-base font-bold uppercase tracking-wide text-black dark:text-white">
            {profiles.length === 0 ? 'No sender profiles yet' : 'No matching profiles'}
          </h2>
          <p className="mt-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 max-w-sm mx-auto leading-relaxed">
            {profiles.length === 0
              ? 'Create your first sender profile to pre-fill value propositions and CTAs across the Research Workspace.'
              : 'Try adjusting your search query or create a new profile for this motion.'}
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="neo-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-display text-xs font-bold uppercase tracking-wide"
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
              <article key={profile.id} className="flex flex-col neo-card overflow-hidden">
                {/* Card Header */}
                <div className="px-5 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="font-display text-base font-bold text-black dark:text-white truncate">
                        {profile.profileName}
                      </h2>
                      {profile.isDefault && (
                        <span className="inline-flex items-center gap-1 rounded-full border-2 border-black bg-[#34D399] text-black px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0">
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>Default</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                      {profile.companyName}
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      {profile.targetPersona}
                    </p>
                  </div>

                  <span className="text-[11px] font-mono font-bold tabular-nums text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
                    {formatRelativeDate(profile.updatedAt)}
                  </span>
                </div>

                {/* Card Body */}
                <div className="p-5 flex-1 space-y-4">
                  <div>
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5">
                      Value Proposition
                    </h3>
                    <p className="text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed">
                      {profile.valueProposition}
                    </p>
                  </div>

                  {profile.caseStudyProof && (
                    <div className="pt-3 border-t-2 border-black/10 dark:border-white/15">
                      <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5">
                        Case Study Proof
                      </h3>
                      <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300 leading-relaxed">
                        {profile.caseStudyProof}
                      </p>
                    </div>
                  )}

                  <div className="pt-3 border-t-2 border-black/10 dark:border-white/15">
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-black dark:text-white mb-1.5">
                      Default CTA
                    </h3>
                    <p className="text-xs font-bold text-[#2563EB] dark:text-[#FACC15]">
                      “{profile.defaultCta}”
                    </p>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-5 py-3 border-t-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] flex flex-wrap items-center justify-between gap-2">
                  {isDeletingThis ? (
                    <div className="w-full flex items-center justify-between gap-3">
                      <span className="text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-400">
                        Delete this profile?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={mutating}
                          className="neo-btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold uppercase"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleConfirmDelete(profile)}
                          disabled={mutating}
                          className="px-2.5 py-1 rounded-lg border-2 border-black bg-red-600 hover:bg-red-700 text-xs font-bold uppercase text-white shadow-[2px_2px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all disabled:opacity-50"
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
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border-2 border-black bg-[#FACC15] hover:bg-[#EAB308] text-black text-xs font-bold uppercase tracking-wide shadow-[2px_2px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all disabled:opacity-50 whitespace-nowrap"
                          >
                            <Star className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Set Default</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(profile)}
                          disabled={mutating}
                          className="neo-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(profile.id)}
                          disabled={mutating}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border-2 border-black dark:border-red-400 bg-white dark:bg-[#1C1C1C] hover:bg-[#FEE2E2] dark:hover:bg-red-950/60 text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-400 shadow-[2px_2px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all disabled:opacity-50"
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
