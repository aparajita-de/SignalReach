import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Cloud,
  HardDrive,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Sun,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import type { BenchmarkMetrics } from '../types/signalreach';

interface HeaderProps {
  metrics: BenchmarkMetrics;
  onOpenMobileNav: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Header({ metrics, onOpenMobileNav }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { user, authReady, openAuthModal, signOut } = useAuth();
  const { showToast } = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    showToast({
      title: 'Signed out',
      description: 'You have been signed out of SignalReach.',
      variant: 'info',
    });
  };

  return (
    <header className="sticky top-0 z-30 h-16 w-full border-b border-slate-200 dark:border-[#232F4D] bg-white/95 dark:bg-[#0B1020]/95 backdrop-blur-sm">
      <div className="h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left: Mobile Drawer Button + Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-[#232F4D] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131B31] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-sm shadow-indigo-500/20"
              aria-hidden="true"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="text-white"
              >
                <path
                  d="M4 12C4 7.58172 7.58172 4 12 4C16.4183 4 20 7.58172 20 12"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeOpacity="0.55"
                />
                <path
                  d="M7.5 12C7.5 9.51472 9.51472 7.5 12 7.5C14.4853 7.5 16.5 9.51472 16.5 12"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeOpacity="0.85"
                />
                <circle cx="12" cy="12" r="2.25" fill="currentColor" />
                <path
                  d="M12 14.5V20M9 18L12 20L15 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              SignalReach
            </span>
          </div>
        </div>

        {/* Center: Compact Live KPI Strip */}
        <div
          aria-label="Pipeline telemetry summary"
          className="hidden md:flex items-center gap-2 lg:gap-2.5 overflow-x-auto"
        >
          <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#232F4D] bg-slate-50 dark:bg-[#131B31] px-2.5 py-1 text-xs whitespace-nowrap shrink-0">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Cache Hit:</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {metrics.cacheHitRate}%
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-500/10 px-2.5 py-1 text-xs whitespace-nowrap shrink-0">
            <span className="text-emerald-800/80 dark:text-emerald-300/90 font-medium">
              QA Pass:
            </span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {metrics.qaPassRate}%
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#232F4D] bg-slate-50 dark:bg-[#131B31] px-2.5 py-1 text-xs whitespace-nowrap shrink-0">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Avg Latency:</span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {metrics.avgLatencySeconds.toFixed(1)}s
            </span>
          </div>
        </div>

        {/* Right: Theme Toggle + Auth Account Control */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#192340] hover:text-slate-900 dark:hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {!authReady ? (
            <div className="h-9 w-24 rounded-lg bg-slate-100 dark:bg-[#131B31] border border-slate-200 dark:border-[#232F4D] animate-pulse" />
          ) : user ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-lg border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] hover:bg-slate-50 dark:hover:bg-[#192340] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                {user.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-6 h-6 rounded-md object-cover shrink-0"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-md bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    {getInitials(user.displayName)}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[120px] truncate whitespace-nowrap">
                  {user.displayName}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] shadow-xl shadow-slate-950/15 dark:shadow-black/40 overflow-hidden z-40"
                >
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-[#232F4D]">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {user.displayName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {user.email}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {user.mode === 'firebase' ? (
                        <>
                          <Cloud
                            className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Cloud sync · Firestore</span>
                        </>
                      ) : (
                        <>
                          <HardDrive
                            className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Demo session · Local storage</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="p-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#131B31] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#192340] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <LogIn className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
