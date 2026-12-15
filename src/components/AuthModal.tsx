import { useEffect } from 'react';
import { AlertCircle, Cloud, HardDrive, Loader2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    signInWithGoogle,
    signInAsDemoUser,
    isSigningIn,
    authError,
    isFirebaseAvailable,
  } = useAuth();
  const { showToast } = useToast();

  useEffect(() => {
    if (!authModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSigningIn) {
        closeAuthModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [authModalOpen, isSigningIn, closeAuthModal]);

  if (!authModalOpen) {
    return null;
  }

  const handleGoogleClick = async () => {
    const ok = await signInWithGoogle();
    if (ok) {
      showToast({
        title: 'Signed in with Google',
        description: 'Your sender profiles are synced to Firestore.',
        variant: 'success',
      });
    }
  };

  const handleDemoClick = () => {
    signInAsDemoUser();
    showToast({
      title: 'Signed in as Demo User',
      description: 'Profiles are stored locally in this browser for testing.',
      variant: 'info',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[1px]"
        onClick={() => !isSigningIn && closeAuthModal()}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md neo-card overflow-hidden">
        <div className="px-6 py-4 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#111111] flex items-center justify-between gap-3">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-sm font-bold uppercase tracking-[0.08em] text-black dark:text-white"
            >
              Sign In To SignalReach
            </h2>
            <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
              Sync sender profiles across sessions or explore locally.
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            disabled={isSigningIn}
            aria-label="Close sign in dialog"
            className="neo-btn-secondary inline-flex items-center justify-center w-8 h-8 rounded-lg disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border-2 border-black bg-[#FEE2E2] dark:bg-red-950/80 dark:border-red-400 px-3.5 py-3 text-xs font-medium text-red-950 dark:text-red-200 shadow-[3px_3px_0px_#000000]"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span className="leading-relaxed">{authError}</span>
            </div>
          )}

          {/* Primary Google Sign-In */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={isSigningIn || !isFirebaseAvailable}
              className="neo-btn-primary w-full inline-flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg disabled:opacity-60 text-sm font-bold uppercase tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
            >
              {isSigningIn ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.16 14.69 3.25 12.17 3.25 7.1 3.25 3 7.36 3 12.56s4.1 9.31 9.17 9.31c5.29 0 8.8-3.72 8.8-8.95 0-.6-.06-1.06-.16-1.82z"
                  />
                </svg>
              )}
              <span>{isSigningIn ? 'Signing in...' : 'Continue with Google'}</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
              <Cloud className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#34D399] shrink-0" aria-hidden="true" />
              <span>Persists sender profiles privately in Firestore.</span>
            </div>
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t-2 border-black/15 dark:border-white/20" />
            <span className="shrink-0 px-3 font-mono text-[11px] font-bold uppercase text-neutral-500 dark:text-neutral-400">
              or
            </span>
            <div className="flex-grow border-t-2 border-black/15 dark:border-white/20" />
          </div>

          {/* Local Demo User Option */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleDemoClick}
              disabled={isSigningIn}
              className="neo-btn-secondary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold uppercase tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <span>Continue as Demo User</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
              <HardDrive className="w-3.5 h-3.5 text-black dark:text-[#FACC15] shrink-0" aria-hidden="true" />
              <span>Instant local testing stored in browser localStorage.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
