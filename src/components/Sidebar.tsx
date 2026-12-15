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
    <nav aria-label="Workspace navigation" className="flex-1 px-3 py-4 space-y-1">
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
            className={`group w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isCollapsed ? 'justify-center px-2' : 'justify-start'
            } ${
              isActive
                ? 'bg-indigo-600/10 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-600/20 dark:ring-indigo-400/25'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#131B31] hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Icon
              className={`w-4 h-4 shrink-0 transition-colors ${
                isActive
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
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
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200 dark:border-[#232F4D] bg-white dark:bg-[#0D1326] transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderNavLinks(collapsed)}

        <div className="p-3 border-t border-slate-200 dark:border-[#232F4D]">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#131B31] hover:text-slate-900 dark:hover:text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              collapsed ? 'justify-center px-2' : 'justify-between'
            }`}
          >
            {!collapsed && <span className="whitespace-nowrap">Collapse Sidebar</span>}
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
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-white dark:bg-[#0D1326] border-r border-slate-200 dark:border-[#232F4D] shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-[#232F4D]">
              <span className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                SignalReach
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#131B31] dark:text-slate-400 transition-colors"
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
