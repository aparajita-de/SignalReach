import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Briefcase,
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
import { useSenderProfiles } from '../context/SenderProfilesContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { checkApiReadiness } from '../services/apiClient';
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
  const { profiles, selectedProfileId, selectProfile } = useSenderProfiles();
  const { showToast } = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [apiStatus, setApiStatus] = useState<'checking' | 'ready' | 'offline'>('checking');
  const [apiUptimeSec, setApiUptimeSec] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const probeApiHealth = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await checkApiReadiness(signal);
      if (data.status === 'ready') {
        setApiStatus('ready');
        setApiUptimeSec(data.uptimeSec);
      } else {
        setApiStatus('offline');
      }
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') return;
      setApiStatus('offline');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void probeApiHealth(controller.signal);
    const interval = window.setInterval(() => {
      void probeApiHealth();
    }, 30_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [probeApiHealth]);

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

  const handleHeaderProfileChange = (nextId: string) => {
    selectProfile(nextId);
    const chosen = profiles.find((p) => p.id === nextId);
    if (chosen) {
      showToast({
        title: `Active sender: ${chosen.profileName}`,
        description: 'Workspace value proposition and CTA synced.',
        variant: 'info',
      });
    }
  };

  return (
    <header className="sticky top-0 z-30 h-16 w-full border-b-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C]">
      <div className="h-full px-3 sm:px-5 flex items-center justify-between gap-3">
        {/* Left: Mobile Drawer Button + Bold SignalReach Logo + v1.0 Cobalt Badge */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden neo-btn-secondary inline-flex items-center justify-center w-9 h-9 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className="w-9 h-9 rounded-lg bg-[#2563EB] border-2 border-black dark:border-white shadow-[2px_2px_0px_#000000] dark:shadow-[2px_2px_0px_#FACC15] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="text-white"
              >
                <path
                  d="M4 12C4 7.58172 7.58172 4 12 4C16.4183 4 20 7.58172 20 12"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeOpacity="0.65"
                />
                <path
                  d="M7.5 12C7.5 9.51472 9.51472 7.5 12 7.5C14.4853 7.5 16.5 9.51472 16.5 12"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="12" r="2.35" fill="#FACC15" />
                <path
                  d="M12 14.5V20M9 18L12 20L15 18"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold tracking-tight text-black dark:text-white whitespace-nowrap">
                SignalReach
              </span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#2563EB] text-white border-2 border-black dark:border-white font-mono text-[10px] font-bold tracking-wider leading-none shadow-[2px_2px_0px_#000000]">
                v1.0
              </span>
            </div>
          </div>
        </div>

        {/* Center: Bordered Telemetry Pill Container */}
        <div
          aria-label="Pipeline telemetry summary"
          className="hidden xl:flex items-center gap-1.5 rounded-full border-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#111111] px-2 py-1 shadow-[3px_3px_0px_#000000] dark:shadow-[3px_3px_0px_#FACC15] overflow-x-auto"
        >
          <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-[#FACC15] text-black px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0">
            <span>Cache Hit:</span>
            <span className="font-mono tabular-nums">{metrics.cacheHitRate}%</span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-[#2563EB] text-white px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0">
            <span>QA Pass:</span>
            <span className="font-mono tabular-nums">{metrics.qaPassRate}%</span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C] text-black dark:text-white px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0">
            <span>Avg Latency:</span>
            <span className="font-mono tabular-nums">{metrics.avgLatencySeconds.toFixed(1)}s</span>
          </div>

          <button
            type="button"
            onClick={() => void probeApiHealth()}
            title={
              apiStatus === 'ready'
                ? `Backend API connected (uptime ${apiUptimeSec ?? 0}s). Click to re-check.`
                : apiStatus === 'offline'
                ? 'Backend API unreachable. Click to retry readiness probe.'
                : 'Checking backend API readiness...'
            }
            aria-label={
              apiStatus === 'ready'
                ? 'API status: Connected'
                : apiStatus === 'offline'
                ? 'API status: Offline'
                : 'API status: Checking'
            }
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-black px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 transition-transform active:translate-x-[1px] active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              apiStatus === 'ready'
                ? 'bg-[#34D399] text-black hover:bg-[#10B981]'
                : apiStatus === 'offline'
                ? 'bg-[#FCA5A5] text-black hover:bg-[#F87171]'
                : 'bg-neutral-200 text-black'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full border border-black shrink-0 ${
                apiStatus === 'ready'
                  ? 'bg-black'
                  : apiStatus === 'offline'
                  ? 'bg-red-700'
                  : 'bg-neutral-600'
              }`}
            />
            <span>
              {apiStatus === 'ready'
                ? 'API Connected'
                : apiStatus === 'offline'
                ? 'API Offline'
                : 'Checking'}
            </span>
          </button>
        </div>

        {/* Right: Compact Sender Profile Selector + Theme Toggle + User Avatar/Sign-In */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Compact API pill on smaller viewports where center telemetry strip is hidden */}
          <button
            type="button"
            onClick={() => void probeApiHealth()}
            title={
              apiStatus === 'ready'
                ? `Backend API connected (uptime ${apiUptimeSec ?? 0}s). Click to re-check.`
                : 'Click to re-check backend API readiness.'
            }
            className={`hidden sm:inline-flex xl:hidden items-center gap-1.5 h-9 px-2.5 rounded-lg border-2 border-black text-[11px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 shadow-[2px_2px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none ${
              apiStatus === 'ready'
                ? 'bg-[#34D399] text-black'
                : apiStatus === 'offline'
                ? 'bg-[#FCA5A5] text-black'
                : 'bg-neutral-200 text-black'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-black shrink-0" aria-hidden="true" />
            <span>{apiStatus === 'ready' ? 'API Connected' : apiStatus === 'offline' ? 'Offline' : '...'}</span>
          </button>

          {/* Compact Sender Profile Dropdown */}
          <div className="hidden md:flex items-center relative">
            <Briefcase
              className="w-3.5 h-3.5 text-black dark:text-white absolute left-2.5 pointer-events-none"
              aria-hidden="true"
            />
            <select
              aria-label="Active Sender Profile"
              value={selectedProfileId}
              onChange={(e) => handleHeaderProfileChange(e.target.value)}
              disabled={profiles.length === 0}
              className="h-9 pl-8 pr-7 max-w-[195px] rounded-lg border-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#111111] text-xs font-bold text-black dark:text-white shadow-[2px_2px_0px_#000000] dark:shadow-[2px_2px_0px_#FACC15] appearance-none cursor-pointer truncate focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60"
            >
              {profiles.length === 0 ? (
                <option value="">No Sender Profile</option>
              ) : (
                profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.profileName}
                    {p.isDefault ? ' ★' : ''}
                  </option>
                ))
              )}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-black dark:text-white absolute right-2 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="neo-btn-secondary inline-flex items-center justify-center w-9 h-9 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#FACC15]" />
            ) : (
              <Moon className="w-4 h-4 text-black" />
            )}
          </button>

          {/* Auth Account Control */}
          {!authReady ? (
            <div className="h-9 w-24 rounded-lg bg-neutral-200 dark:bg-[#262626] border-2 border-black dark:border-white animate-pulse" />
          ) : user ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="neo-btn-secondary inline-flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                {user.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-6 h-6 rounded-md border border-black object-cover shrink-0"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-md bg-[#FACC15] border-2 border-black text-black text-[11px] font-extrabold flex items-center justify-center shrink-0">
                    {getInitials(user.displayName)}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-bold text-black dark:text-white max-w-[115px] truncate whitespace-nowrap">
                  {user.displayName}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-black dark:text-white transition-transform duration-150 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2.5 w-64 neo-card overflow-hidden z-40"
                >
                  <div className="px-4 py-3 border-b-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#111111]">
                    <p className="text-sm font-bold text-black dark:text-white truncate">
                      {user.displayName}
                    </p>
                    <p className="text-xs font-mono text-neutral-600 dark:text-neutral-400 truncate">
                      {user.email}
                    </p>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border-2 border-black bg-[#34D399] text-black text-[11px] font-bold">
                      {user.mode === 'firebase' ? (
                        <>
                          <Cloud className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Cloud Sync · Firestore</span>
                        </>
                      ) : (
                        <>
                          <HardDrive className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Demo · Local Storage</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="p-2">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border-2 border-transparent hover:border-black dark:hover:border-red-400 transition-colors"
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
              className="neo-btn-primary inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-bold uppercase tracking-wide whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
