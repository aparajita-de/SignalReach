/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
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
import {
  fetchCacheMetrics,
  fetchLatencyMetrics,
  fetchQaMetrics,
  fetchUsageMetrics,
} from './services/apiClient';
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
  const [metrics, setMetrics] = useState<BenchmarkMetrics>(INITIAL_METRICS);

  const refreshMetrics = useCallback(async (signal?: AbortSignal) => {
    try {
      const [cacheStats, usageStats, qaStats, latencyStats] = await Promise.all([
        fetchCacheMetrics(signal),
        fetchUsageMetrics(signal),
        fetchQaMetrics(signal),
        fetchLatencyMetrics(signal),
      ]);

      setMetrics((prev) => ({
        ...prev,
        totalRuns: Math.max(
          cacheStats.totalRequests,
          usageStats.totalCalls,
          latencyStats.totalCompletedJobs
        ),
        cacheHitRate: cacheStats.cacheHitRatePct,
        qaPassRate: qaStats.finalPassRatePct,
        avgLatencySeconds:
          latencyStats.totalCompletedJobs > 0
            ? latencyStats.avgLatencySec
            : usageStats.avgDurationMs > 0
            ? Number((usageStats.avgDurationMs / 1000).toFixed(1))
            : prev.avgLatencySeconds,
        avgCostUsd: usageStats.avgCostPerLeadUsd,
        totalTokensUsed: usageStats.totalTokens,
        lastUpdatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') return;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refreshMetrics(controller.signal);
    return () => controller.abort();
  }, [refreshMetrics]);

  const renderActivePage = () => {
    switch (activeView) {
      case 'research-workspace':
        return <ResearchWorkspacePage onRefreshMetrics={() => refreshMetrics()} />;
      case 'bulk-csv-queue':
        return <BulkCsvQueuePage />;
      case 'sender-profiles':
        return <SenderProfilesPage />;
      case 'analytics-costs':
        return <AnalyticsCostsPage metrics={metrics} />;
      case 'prompt-evals':
        return <PromptEvalsPage />;
      default:
        return <ResearchWorkspacePage onRefreshMetrics={() => refreshMetrics()} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col neo-grid-canvas text-black dark:text-white transition-colors duration-150">
      <Header
        metrics={metrics}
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
