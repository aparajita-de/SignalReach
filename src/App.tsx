/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { ToastStack } from './components/ToastStack';
import { AuthProvider } from './context/AuthContext';
import { SenderProfilesProvider } from './context/SenderProfilesContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AnalyticsCostsPage } from './pages/AnalyticsCostsPage';
import { BulkCsvQueuePage } from './pages/BulkCsvQueuePage';
import { PromptEvalsPage } from './pages/PromptEvalsPage';
import { ResearchWorkspacePage } from './pages/ResearchWorkspacePage';
import { SenderProfilesPage } from './pages/SenderProfilesPage';
import type { BenchmarkMetrics, NavViewId } from './types/signalreach';

const INITIAL_METRICS: BenchmarkMetrics = {
  totalRuns: 0,
  cacheHitRate: 0,
  qaPassRate: 0,
  avgLatencySeconds: 0.0,
  avgCostUsd: 0,
  totalTokensUsed: 0,
};

function AppShell() {
  const [activeView, setActiveView] = useState<NavViewId>('research-workspace');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const renderActivePage = () => {
    switch (activeView) {
      case 'research-workspace':
        return <ResearchWorkspacePage />;
      case 'bulk-csv-queue':
        return <BulkCsvQueuePage />;
      case 'sender-profiles':
        return <SenderProfilesPage />;
      case 'analytics-costs':
        return <AnalyticsCostsPage metrics={INITIAL_METRICS} />;
      case 'prompt-evals':
        return <PromptEvalsPage />;
      default:
        return <ResearchWorkspacePage />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B1020] text-slate-900 dark:text-slate-100 transition-colors duration-150">
      <Header
        metrics={INITIAL_METRICS}
        onOpenMobileNav={() => setMobileNavOpen(true)}
      />

      <div className="flex-1 flex min-h-0">
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <main className="flex-1 min-w-0 overflow-y-auto">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {renderActivePage()}
          </div>
        </main>
      </div>

      <AuthModal />
      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <SenderProfilesProvider>
              <AppShell />
            </SenderProfilesProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
