import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase';
import {
  PROFILE_CONSTRAINTS,
  type AuthMode,
  type SenderProfile,
  type SenderProfileDraft,
} from '../types/signalreach';

const COLLECTION_NAME = 'senderProfiles';
const LOCAL_STORAGE_PREFIX = 'signalreach-profiles-v1:';
const SEEDED_FLAG_PREFIX = 'signalreach-seeded-v1:';
const MAX_PROFILES_PER_QUERY = 50;

export const SEED_EXAMPLE_PROFILE: SenderProfileDraft = {
  profileName: 'Enterprise DevTools Pitch',
  companyName: 'VelocityCI',
  targetPersona: 'VP of Engineering & Platform Engineering Leads',
  valueProposition:
    'We help scaling engineering organizations cut CI/CD flakiness by 62% and automate release readiness checks across monorepos without slowing down weekly shipping cadences.',
  caseStudyProof:
    'Within 30 days of rollout, Acme Cloud cut broken main-branch merges by 54% and reclaimed 6.5 engineering hours per squad every week.',
  defaultCta: 'Open to a 10-minute walkthrough next week?',
  isDefault: true,
};

export interface ProfileRepository {
  listProfiles(userId: string): Promise<SenderProfile[]>;
  createProfile(userId: string, draft: SenderProfileDraft): Promise<SenderProfile>;
  updateProfile(
    userId: string,
    profileId: string,
    draft: SenderProfileDraft
  ): Promise<SenderProfile>;
  deleteProfile(userId: string, profileId: string): Promise<void>;
  setDefaultProfile(userId: string, profileId: string): Promise<SenderProfile[]>;
  seedDefaultProfileIfNeeded(userId: string): Promise<SenderProfile[]>;
}

function generateProfileId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `prof_${Date.now()}_${randomPart}`;
}

function sanitizeDraft(draft: SenderProfileDraft): SenderProfileDraft {
  return {
    profileName: draft.profileName.trim().slice(0, PROFILE_CONSTRAINTS.profileNameMaxLength),
    companyName: draft.companyName.trim().slice(0, PROFILE_CONSTRAINTS.companyNameMaxLength),
    targetPersona: draft.targetPersona.trim().slice(0, PROFILE_CONSTRAINTS.targetPersonaMaxLength),
    valueProposition: draft.valueProposition
      .trim()
      .slice(0, PROFILE_CONSTRAINTS.valuePropositionMaxLength),
    caseStudyProof: draft.caseStudyProof
      .trim()
      .slice(0, PROFILE_CONSTRAINTS.caseStudyProofMaxLength),
    defaultCta: draft.defaultCta.trim().slice(0, PROFILE_CONSTRAINTS.defaultCtaMaxLength),
    isDefault: Boolean(draft.isDefault),
  };
}

function sortProfiles(profiles: SenderProfile[]): SenderProfile[] {
  return [...profiles].sort((a, b) => {
    if (a.isDefault !== b.isDefault) {
      return a.isDefault ? -1 : 1;
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

function hasAlreadySeeded(userId: string): boolean {
  try {
    return window.localStorage.getItem(`${SEEDED_FLAG_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

function markSeeded(userId: string): void {
  try {
    window.localStorage.setItem(`${SEEDED_FLAG_PREFIX}${userId}`, '1');
  } catch {
    // Ignore storage errors
  }
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

// ---------------------------------------------------------------------------
// LocalStorage Repository (Demo Mode & Offline/Fallback)
// ---------------------------------------------------------------------------
class LocalProfileRepository implements ProfileRepository {
  private readAll(userId: string): SenderProfile[] {
    try {
      const raw = window.localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${userId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as SenderProfile[];
      return Array.isArray(parsed) ? sortProfiles(parsed) : [];
    } catch {
      return [];
    }
  }

  private writeAll(userId: string, profiles: SenderProfile[]): void {
    try {
      window.localStorage.setItem(
        `${LOCAL_STORAGE_PREFIX}${userId}`,
        JSON.stringify(sortProfiles(profiles))
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  async listProfiles(userId: string): Promise<SenderProfile[]> {
    return this.readAll(userId);
  }

  async createProfile(userId: string, draft: SenderProfileDraft): Promise<SenderProfile> {
    const clean = sanitizeDraft(draft);
    const existing = this.readAll(userId);
    const now = new Date().toISOString();
    const shouldBeDefault = clean.isDefault || existing.length === 0;

    const nextProfile: SenderProfile = {
      id: generateProfileId(),
      userId,
      ...clean,
      isDefault: shouldBeDefault,
      createdAt: now,
      updatedAt: now,
    };

    const updatedList = existing.map((item) =>
      shouldBeDefault && item.isDefault ? { ...item, isDefault: false, updatedAt: now } : item
    );

    this.writeAll(userId, [nextProfile, ...updatedList]);
    markSeeded(userId);
    return nextProfile;
  }

  async updateProfile(
    userId: string,
    profileId: string,
    draft: SenderProfileDraft
  ): Promise<SenderProfile> {
    const clean = sanitizeDraft(draft);
    const existing = this.readAll(userId);
    const now = new Date().toISOString();
    let updatedTarget: SenderProfile | null = null;

    const nextList = existing.map((item) => {
      if (item.id === profileId) {
        updatedTarget = {
          ...item,
          ...clean,
          updatedAt: now,
        };
        return updatedTarget;
      }
      if (clean.isDefault && item.isDefault) {
        return { ...item, isDefault: false, updatedAt: now };
      }
      return item;
    });

    if (!updatedTarget) {
      throw new Error('Sender profile not found.');
    }

    this.writeAll(userId, nextList);
    return updatedTarget;
  }

  async deleteProfile(userId: string, profileId: string): Promise<void> {
    const existing = this.readAll(userId);
    const target = existing.find((item) => item.id === profileId);
    const remaining = existing.filter((item) => item.id !== profileId);

    if (target?.isDefault && remaining.length > 0) {
      remaining[0] = {
        ...remaining[0],
        isDefault: true,
        updatedAt: new Date().toISOString(),
      };
    }

    this.writeAll(userId, remaining);
  }

  async setDefaultProfile(userId: string, profileId: string): Promise<SenderProfile[]> {
    const existing = this.readAll(userId);
    const now = new Date().toISOString();

    const nextList = existing.map((item) => {
      const nextDefault = item.id === profileId;
      if (item.isDefault === nextDefault) {
        return item;
      }
      return { ...item, isDefault: nextDefault, updatedAt: now };
    });

    this.writeAll(userId, nextList);
    return sortProfiles(nextList);
  }

  async seedDefaultProfileIfNeeded(userId: string): Promise<SenderProfile[]> {
    const existing = this.readAll(userId);
    if (existing.length > 0 || hasAlreadySeeded(userId)) {
      return existing;
    }
    const seeded = await this.createProfile(userId, SEED_EXAMPLE_PROFILE);
    return [seeded];
  }
}

// ---------------------------------------------------------------------------
// Firestore Repository (Authenticated Cloud Sync)
// ---------------------------------------------------------------------------
class FirestoreProfileRepository implements ProfileRepository {
  private getDb() {
    if (!db) {
      throw new Error('Firestore is not initialized.');
    }
    return db;
  }

  async listProfiles(userId: string): Promise<SenderProfile[]> {
    const firestore = this.getDb();
    try {
      const q = query(
        collection(firestore, COLLECTION_NAME),
        where('userId', '==', userId),
        limit(MAX_PROFILES_PER_QUERY)
      );
      const snapshot = await getDocs(q);
      const profiles: SenderProfile[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: typeof data.id === 'string' ? data.id : docSnap.id,
          userId: String(data.userId ?? userId),
          profileName: String(data.profileName ?? ''),
          companyName: String(data.companyName ?? ''),
          targetPersona: String(data.targetPersona ?? ''),
          valueProposition: String(data.valueProposition ?? ''),
          caseStudyProof: String(data.caseStudyProof ?? ''),
          defaultCta: String(data.defaultCta ?? ''),
          isDefault: Boolean(data.isDefault),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      return sortProfiles(profiles);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
    }
  }

  async createProfile(userId: string, draft: SenderProfileDraft): Promise<SenderProfile> {
    const firestore = this.getDb();
    const clean = sanitizeDraft(draft);
    const existing = await this.listProfiles(userId);
    const shouldBeDefault = clean.isDefault || existing.length === 0;
    const profileId = generateProfileId();
    const docPath = `${COLLECTION_NAME}/${profileId}`;

    try {
      const batch = writeBatch(firestore);

      if (shouldBeDefault) {
        for (const item of existing) {
          if (item.isDefault) {
            batch.update(doc(firestore, COLLECTION_NAME, item.id), {
              isDefault: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      batch.set(doc(firestore, COLLECTION_NAME, profileId), {
        id: profileId,
        userId,
        profileName: clean.profileName,
        companyName: clean.companyName,
        targetPersona: clean.targetPersona,
        valueProposition: clean.valueProposition,
        caseStudyProof: clean.caseStudyProof,
        defaultCta: clean.defaultCta,
        isDefault: shouldBeDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      markSeeded(userId);

      const nowIso = new Date().toISOString();
      return {
        id: profileId,
        userId,
        ...clean,
        isDefault: shouldBeDefault,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  async updateProfile(
    userId: string,
    profileId: string,
    draft: SenderProfileDraft
  ): Promise<SenderProfile> {
    const firestore = this.getDb();
    const clean = sanitizeDraft(draft);
    const docPath = `${COLLECTION_NAME}/${profileId}`;

    try {
      const existing = await this.listProfiles(userId);
      const current = existing.find((item) => item.id === profileId);
      const batch = writeBatch(firestore);

      if (clean.isDefault) {
        for (const item of existing) {
          if (item.id !== profileId && item.isDefault) {
            batch.update(doc(firestore, COLLECTION_NAME, item.id), {
              isDefault: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      batch.update(doc(firestore, COLLECTION_NAME, profileId), {
        profileName: clean.profileName,
        companyName: clean.companyName,
        targetPersona: clean.targetPersona,
        valueProposition: clean.valueProposition,
        caseStudyProof: clean.caseStudyProof,
        defaultCta: clean.defaultCta,
        isDefault: clean.isDefault,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      return {
        id: profileId,
        userId,
        ...clean,
        createdAt: current?.createdAt,
        updatedAt: new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }

  async deleteProfile(userId: string, profileId: string): Promise<void> {
    const firestore = this.getDb();
    const docPath = `${COLLECTION_NAME}/${profileId}`;

    try {
      const existing = await this.listProfiles(userId);
      const target = existing.find((item) => item.id === profileId);
      const remaining = existing.filter((item) => item.id !== profileId);

      if (target?.isDefault && remaining.length > 0) {
        const batch = writeBatch(firestore);
        batch.delete(doc(firestore, COLLECTION_NAME, profileId));
        batch.update(doc(firestore, COLLECTION_NAME, remaining[0].id), {
          isDefault: true,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await deleteDoc(doc(firestore, COLLECTION_NAME, profileId));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  }

  async setDefaultProfile(userId: string, profileId: string): Promise<SenderProfile[]> {
    const firestore = this.getDb();
    const docPath = `${COLLECTION_NAME}/${profileId}`;

    try {
      const existing = await this.listProfiles(userId);
      const batch = writeBatch(firestore);
      const nowIso = new Date().toISOString();

      for (const item of existing) {
        const shouldBeDefault = item.id === profileId;
        if (item.isDefault !== shouldBeDefault) {
          batch.update(doc(firestore, COLLECTION_NAME, item.id), {
            isDefault: shouldBeDefault,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();

      return sortProfiles(
        existing.map((item) => ({
          ...item,
          isDefault: item.id === profileId,
          updatedAt: item.id === profileId || item.isDefault ? nowIso : item.updatedAt,
        }))
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }

  async seedDefaultProfileIfNeeded(userId: string): Promise<SenderProfile[]> {
    const existing = await this.listProfiles(userId);
    if (existing.length > 0 || hasAlreadySeeded(userId)) {
      if (existing.length > 0) {
        markSeeded(userId);
      }
      return existing;
    }
    const seeded = await this.createProfile(userId, SEED_EXAMPLE_PROFILE);
    return [seeded];
  }
}

const localRepo = new LocalProfileRepository();
const firestoreRepo = new FirestoreProfileRepository();

export function getProfileRepository(mode: AuthMode | 'guest'): ProfileRepository {
  if (mode === 'firebase' && isFirebaseConfigured && db) {
    return firestoreRepo;
  }
  return localRepo;
}
