'use client';

/**
 * TabBar -- Horizontal tab navigation for the dashboard.
 *
 * Renders tabs: Scheduled, Sent, Analytics, Failed (DLQ).
 * Active tab uses indigo-600 bottom border + text. Inactive uses slate-500.
 * Each tab displays a count badge from the dashboard stats.
 */

interface TabDefinition {
  key: string;
  label: string;
  count?: number;
}

interface TabBarProps {
  tabs: TabDefinition[];
  activeTab: string;
  onTabChange: (tabKey: string) => void;
}

export default function TabBar({ tabs, activeTab, onTabChange }: TabBarProps) {
  return (
    <nav className="flex gap-6 -mb-px overflow-x-auto" aria-label="Dashboard Tabs">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            onClick={() => onTabChange(tab.key)}
            className={`
              flex items-center gap-2 py-3.5 px-1 text-sm font-medium whitespace-nowrap
              border-b-2 transition-colors cursor-pointer
              ${
                isActive
                  ? 'border-indigo-600 text-indigo-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }
            `}
          >
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span
                className={`
                  text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded-md
                  ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-600'
                      : 'bg-slate-100 text-slate-500'
                  }
                `}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
