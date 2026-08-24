'use client';

/**
 * StatCard -- Displays a single KPI metric with an icon, count, and label.
 *
 * Used in the dashboard header row to show Total Scheduled, Sent, Failed,
 * and Rate-Limited counts at a glance.
 */

import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: ReactNode;
  accentColor?: string;
}

export default function StatCard({
  label,
  value,
  icon,
  accentColor = 'text-slate-900',
}: StatCardProps) {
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
