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
  selectedProfileId: string;
  selectedProfile: SenderProfile | null;
  selectProfile: (profileId: string) => void;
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
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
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
      const nextDefault = list.find((item) => item.isDefault) ?? list[0] ?? null;
      setSelectedProfileId(nextDefault ? nextDefault.id : '');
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

  const selectProfile = useCallback((profileId: string) => {
    setSelectedProfileId(profileId);
  }, []);

  const createProfile = useCallback(
    async (draft: SenderProfileDraft): Promise<SenderProfile> => {
      setMutating(true);
      setError(null);
      try {
        const created = await repo.createProfile(activeUserId, draft);
        const refreshed = await repo.listProfiles(activeUserId);
        setProfiles(refreshed);
        if (created.isDefault) {
          setSelectedProfileId(created.id);
        }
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
        if (updated.isDefault) {
          setSelectedProfileId(updated.id);
        }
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
        setSelectedProfileId((prev) => {
          if (prev && refreshed.some((item) => item.id === prev)) {
            return prev;
          }
          const nextDef = refreshed.find((item) => item.isDefault) ?? refreshed[0];
          return nextDef ? nextDef.id : '';
        });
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
        setSelectedProfileId(profileId);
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

  const selectedProfile = useMemo(
    () => profiles.find((item) => item.id === selectedProfileId) ?? defaultProfile,
    [profiles, selectedProfileId, defaultProfile]
  );

  return (
    <SenderProfilesContext.Provider
      value={{
        profiles,
        defaultProfile,
        selectedProfileId,
        selectedProfile,
        selectProfile,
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
