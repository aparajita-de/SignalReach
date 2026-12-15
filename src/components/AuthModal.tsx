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
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
        onClick={() => !isSigningIn && closeAuthModal()}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] shadow-2xl shadow-slate-950/25 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#232F4D] flex items-center justify-between gap-3">
          <div>
            <h2
              id="auth-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Sign in to SignalReach
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Sync sender profiles across sessions or explore locally.
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            disabled={isSigningIn}
            aria-label="Close sign in dialog"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#192340] transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-3 text-xs text-rose-800 dark:text-rose-300"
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
              className="w-full inline-flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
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

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Persists sender profiles privately in Firestore.</span>
            </div>
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200 dark:border-[#232F4D]" />
            <span className="shrink-0 px-3 text-xs text-slate-400 dark:text-slate-500">or</span>
            <div className="flex-grow border-t border-slate-200 dark:border-[#232F4D]" />
          </div>

          {/* Local Demo User Option */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleDemoClick}
              disabled={isSigningIn}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-[#232F4D] bg-slate-50 dark:bg-[#0B1020] hover:bg-slate-100 dark:hover:bg-[#192340] text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <span>Continue as Demo User</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <HardDrive className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              <span>Instant local testing stored in browser localStorage.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
