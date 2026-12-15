import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../services/firebase';
import type { AppUser } from '../types/signalreach';

const DEMO_STORAGE_KEY = 'signalreach-demo-session';

const DEMO_USER: AppUser = {
  uid: 'demo-user-local',
  displayName: 'Alex Morgan',
  email: 'alex.morgan@signalreach.demo',
  photoURL: null,
  mode: 'demo',
};

interface AuthContextValue {
  user: AppUser | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isFirebaseAvailable: boolean;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInAsDemoUser: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapFirebaseUser(fbUser: FirebaseUser): AppUser {
  return {
    uid: fbUser.uid,
    displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'SignalReach User',
    email: fbUser.email || '',
    photoURL: fbUser.photoURL,
    mode: 'firebase',
  };
}

function readStoredDemoUser(): AppUser | null {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppUser;
    if (parsed && parsed.uid && parsed.mode === 'demo') {
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setUser(readStoredDemoUser());
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        try {
          window.localStorage.removeItem(DEMO_STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
        setUser(mapFirebaseUser(fbUser));
      } else {
        setUser(readStoredDemoUser());
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  const openAuthModal = useCallback(() => {
    setAuthError(null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthError(null);
    setAuthModalOpen(false);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError('Firebase Auth is not configured yet. Use "Continue as Demo User" for local testing.');
      return false;
    }

    setIsSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      try {
        window.localStorage.removeItem(DEMO_STORAGE_KEY);
      } catch {
        // Ignore storage error
      }
      setUser(mapFirebaseUser(result.user));
      setAuthModalOpen(false);
      return true;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing authentication.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Browser blocked the sign-in popup. Allow popups for this site or continue as Demo User.');
      } else {
        setAuthError(
          error instanceof Error ? error.message : 'Unable to complete Google Sign-In.'
        );
      }
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signInAsDemoUser = useCallback(() => {
    setAuthError(null);
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(DEMO_USER));
    } catch {
      // Ignore storage errors
    }
    setUser(DEMO_USER);
    setAuthModalOpen(false);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    try {
      window.localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    if (isFirebaseConfigured && auth && auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isSigningIn,
        authError,
        isFirebaseAvailable: isFirebaseConfigured,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        clearAuthError,
        signInWithGoogle,
        signInAsDemoUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
