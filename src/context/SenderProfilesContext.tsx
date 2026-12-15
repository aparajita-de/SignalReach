import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { getProfileRepository } from '../services/profileRepository';
import type { SenderProfile, SenderProfileDraft } from '../types/signalreach';

interface SenderProfilesContextValue {
  profiles: SenderProfile[];
  defaultProfile: SenderProfile | null;
  loading: boolean;
  mutating: boolean;
  error: string | null;
  storageBackend: 'firestore' | 'localStorage';
  refreshProfiles: () => Promise<void>;
  createProfile: (draft: SenderProfileDraft) => Promise<SenderProfile>;
  updateProfile: (profileId: string, draft: SenderProfileDraft) => Promise<SenderProfile>;
  deleteProfile: (profileId: string) => Promise<void>;
  setDefaultProfile: (profileId: string) => Promise<void>;
}

const GUEST_USER_ID = 'guest-local-user';

const SenderProfilesContext = createContext<SenderProfilesContextValue | undefined>(undefined);

export function SenderProfilesProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const [profiles, setProfiles] = useState<SenderProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeUserId = user ? user.uid : GUEST_USER_ID;
  const activeMode = user ? user.mode : 'guest';
  const storageBackend: 'firestore' | 'localStorage' =
    activeMode === 'firebase' ? 'firestore' : 'localStorage';

  const repo = useMemo(() => getProfileRepository(activeMode), [activeMode]);

  const loadProfiles = useCallback(async () => {
    if (!authReady) return;
    setLoading(true);
    setError(null);
    try {
      const list = await repo.seedDefaultProfileIfNeeded(activeUserId);
      setProfiles(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load sender profiles.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [authReady, activeUserId, repo]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const createProfile = useCallback(
    async (draft: SenderProfileDraft): Promise<SenderProfile> => {
      setMutating(true);
      setError(null);
      try {
        const created = await repo.createProfile(activeUserId, draft);
        const refreshed = await repo.listProfiles(activeUserId);
        setProfiles(refreshed);
        return created;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to create sender profile.';
        setError(msg);
        throw err;
      } finally {
        setMutating(false);
      }
    },
    [activeUserId, repo]
  );

  const updateProfile = useCallback(
    async (profileId: string, draft: SenderProfileDraft): Promise<SenderProfile> => {
      setMutating(true);
      setError(null);
      try {
        const updated = await repo.updateProfile(activeUserId, profileId, draft);
        const refreshed = await repo.listProfiles(activeUserId);
        setProfiles(refreshed);
        return updated;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to update sender profile.';
        setError(msg);
        throw err;
      } finally {
        setMutating(false);
      }
    },
    [activeUserId, repo]
  );

  const deleteProfile = useCallback(
    async (profileId: string): Promise<void> => {
      setMutating(true);
      setError(null);
      try {
        await repo.deleteProfile(activeUserId, profileId);
        const refreshed = await repo.listProfiles(activeUserId);
        setProfiles(refreshed);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to delete sender profile.';
        setError(msg);
        throw err;
      } finally {
        setMutating(false);
      }
    },
    [activeUserId, repo]
  );

  const setDefaultProfile = useCallback(
    async (profileId: string): Promise<void> => {
      setMutating(true);
      setError(null);
      try {
        const updatedList = await repo.setDefaultProfile(activeUserId, profileId);
        setProfiles(updatedList);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to update default profile.';
        setError(msg);
        throw err;
      } finally {
        setMutating(false);
      }
    },
    [activeUserId, repo]
  );

  const defaultProfile = useMemo(
    () => profiles.find((item) => item.isDefault) ?? profiles[0] ?? null,
    [profiles]
  );

  return (
    <SenderProfilesContext.Provider
      value={{
        profiles,
        defaultProfile,
        loading,
        mutating,
        error,
        storageBackend,
        refreshProfiles: loadProfiles,
        createProfile,
        updateProfile,
        deleteProfile,
        setDefaultProfile,
      }}
    >
      {children}
    </SenderProfilesContext.Provider>
  );
}

export function useSenderProfiles(): SenderProfilesContextValue {
  const ctx = useContext(SenderProfilesContext);
  if (!ctx) {
    throw new Error('useSenderProfiles must be used within a SenderProfilesProvider');
  }
  return ctx;
}
