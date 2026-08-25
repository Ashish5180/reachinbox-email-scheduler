'use client';

/**
 * StatCard -- Displays a single KPI metric with an icon, count, and label.
 *
 * Used in the dashboard header row to show Total Scheduled, Sent, Failed,
 * and Rate-Limited counts at a glance. Supports skeleton loading state.
 */

import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: ReactNode;
  accentColor?: string;
  isLoading?: boolean;
}

export default function StatCard({
  label,
  value,
  icon,
  accentColor = 'text-slate-900',
  isLoading = false,
}: StatCardProps) {
  if (isLoading) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex items-center gap-4 min-w-0">
        <div className="h-5 w-5 rounded bg-slate-200/80 animate-pulse flex-shrink-0" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-6 w-16 bg-slate-100 rounded-md animate-pulse" />
          <div className="h-3 w-20 bg-slate-100 rounded-md animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 flex items-center gap-4 min-w-0">
      <div className={`flex-shrink-0 ${accentColor}`}>{icon}</div>
      <div className="min-w-0">
        <p className={`text-2xl font-semibold tabular-nums ${accentColor}`}>
          {value}
        </p>
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mt-0.5 truncate">
          {label}
        </p>
      </div>
    </div>
  );
}
