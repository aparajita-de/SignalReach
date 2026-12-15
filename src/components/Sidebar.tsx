import {
  BarChart3,
  FileSpreadsheet,
  FlaskConical,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  UserSquare2,
  X,
} from 'lucide-react';
import type { NavViewId } from '../types/signalreach';

export interface NavItemConfig {
  id: NavViewId;
  label: string;
  shortDescription: string;
  icon: typeof Radar;
}

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'research-workspace',
    label: 'Research Workspace',
    shortDescription: 'Single-lead dossier & outreach drafts',
    icon: Radar,
  },
  {
    id: 'bulk-csv-queue',
    label: 'Bulk CSV Queue',
    shortDescription: 'Batch prospect enrichment',
    icon: FileSpreadsheet,
  },
  {
    id: 'sender-profiles',
    label: 'Sender Profiles',
    shortDescription: 'Reusable positioning & CTAs',
    icon: UserSquare2,
  },
  {
    id: 'analytics-costs',
    label: 'Analytics & Costs',
    shortDescription: 'Cache hit, latency & token spend',
    icon: BarChart3,
  },
  {
    id: 'prompt-evals',
    label: 'Prompt Evals',
    shortDescription: 'QA rubric & citation benchmarks',
    icon: FlaskConical,
  },
];

interface SidebarProps {
  activeView: NavViewId;
  onSelectView: (view: NavViewId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  onSelectView,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleNavClick = (id: NavViewId) => {
    onSelectView(id);
    onCloseMobile();
  };

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav aria-label="Workspace navigation" className="flex-1 px-3 py-4 space-y-2">
      {!isCollapsed && (
        <p className="px-2 pb-1 font-display text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400">
          Studio Views
        </p>
      )}
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeView === item.id;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavClick(item.id)}
            title={isCollapsed ? item.label : undefined}
            aria-current={isActive ? 'page' : undefined}
            className={`group w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              isCollapsed ? 'justify-center px-2' : 'justify-start'
            } ${
              isActive
                ? 'neo-pill-yellow font-bold text-black'
                : 'border-2 border-transparent text-neutral-800 dark:text-neutral-200 font-semibold hover:bg-white dark:hover:bg-[#1C1C1C] hover:border-black dark:hover:border-white hover:shadow-[2px_2px_0px_#000000] dark:hover:shadow-[2px_2px_0px_#FACC15]'
            }`}
          >
            <Icon
              className={`w-4 h-4 shrink-0 ${
                isActive
                  ? 'text-black'
                  : 'text-neutral-700 dark:text-neutral-300 group-hover:text-black dark:group-hover:text-white'
              }`}
              aria-hidden="true"
            />
            {!isCollapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r-2 border-black dark:border-white bg-[#FAF9F5] dark:bg-[#141414] transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {renderNavLinks(collapsed)}

        <div className="p-3 border-t-2 border-black dark:border-white">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`neo-btn-secondary w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              collapsed ? 'justify-center px-2' : 'justify-between'
            }`}
          >
            {!collapsed && <span className="whitespace-nowrap">Collapse</span>}
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            ) : (
              <PanelLeftClose className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-[#FAF9F5] dark:bg-[#141414] border-r-2 border-black dark:border-white shadow-[6px_0px_0px_#000000]">
            <div className="h-16 px-4 flex items-center justify-between border-b-2 border-black dark:border-white bg-white dark:bg-[#1C1C1C]">
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold text-black dark:text-white">
                  SignalReach
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#2563EB] text-white border-2 border-black font-mono text-[10px] font-bold">
                  v1.0
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="neo-btn-secondary inline-flex items-center justify-center w-8 h-8 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNavLinks(false)}
          </aside>
        </div>
      )}
    </>
  );
}
