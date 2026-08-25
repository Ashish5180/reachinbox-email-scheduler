'use client';

/**
 * HeatmapGrid -- 7x24 temporal heatmap showing delivery density and optimal send windows.
 *
 * Rows: Days of week (Mon-Sun). Columns: Hours (00:00 - 23:00).
 * Relative density scaling:
 * - Empty (0 count): Light neutral background (bg-slate-100/80)
 * - Low (< 25%): bg-indigo-100
 * - Medium (25% - 50%): bg-indigo-300
 * - High (50% - 75%): bg-indigo-500
 * - Peak (> 75%): bg-indigo-700
 */

import { useState } from 'react';
import type { HeatmapCell } from '@/lib/types';

interface HeatmapGridProps {
  data: HeatmapCell[];
}

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Returns Tailwind class names based on relative dispatch density (count / maxCount).
 */
function getCellDensityClass(count: number, maxCount: number): string {
  if (count === 0 || maxCount === 0) {
    return 'bg-slate-100/80 border border-slate-200/50';
  }

  const ratio = count / maxCount;
  if (ratio < 0.25) {
    return 'bg-indigo-100 border border-indigo-200/60';
  }
  if (ratio < 0.5) {
    return 'bg-indigo-300 border border-indigo-300/80';
  }
  if (ratio < 0.75) {
    return 'bg-indigo-500 border border-indigo-500';
  }
  return 'bg-indigo-700 border border-indigo-700';
}

export default function HeatmapGrid({ data }: HeatmapGridProps) {
  const [tooltip, setTooltip] = useState<{
    cell: HeatmapCell;
    x: number;
    y: number;
  } | null>(null);

  if (data.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide mb-4">
          Optimal Send-Time Heatmap (7-Day)
        </h3>
        <div className="flex items-center justify-center h-48 text-sm text-slate-400">
          No heatmap telemetry data available
        </div>
      </div>
    );
  }

  // Calculate highest count for relative density scaling
  const maxCount = Math.max(1, ...data.map((c) => c.sentCount || 0));

  // Build O(1) cell lookup: key = "dayOfWeek_hour"
  const cellLookup = new Map<string, HeatmapCell>();
  for (const cell of data) {
    cellLookup.set(`${cell.dayOfWeek}_${cell.hour}`, cell);
  }

  // Reorder: dayOfWeek 1=Mon ... 6=Sat, 0=Sun -> Mon first, Sun last
  const dayIndices = [1, 2, 3, 4, 5, 6, 0];
  const hours = Array.from({ length: 24 }, (_, i) => i);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
            Optimal Send-Time Heatmap (7-Day Matrix)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Hourly email dispatch volume and engagement window recommendation scores
          </p>
        </div>

        {/* Legend */}
        <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-slate-100/80 border border-slate-200/50 inline-block" />
            <span>Empty</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-slate-400">Low</span>
            <div className="flex gap-0.5">
              <span className="w-3 h-3 rounded-sm bg-indigo-100 border border-indigo-200/60" />
              <span className="w-3 h-3 rounded-sm bg-indigo-300 border border-indigo-300/80" />
              <span className="w-3 h-3 rounded-sm bg-indigo-500 border border-indigo-500" />
              <span className="w-3 h-3 rounded-sm bg-indigo-700 border border-indigo-700" />
            </div>
            <span className="text-slate-400">High</span>
          </div>
        </div>
      </div>

      <div className="relative overflow-x-auto">
        <div className="min-w-[620px]">
          {/* Hour Headers */}
          <div className="flex ml-10 mb-1.5">
            {hours.map((hour) => (
              <div
                key={hour}
                className="flex-1 text-center text-[10px] text-slate-400 tabular-nums font-mono"
              >
                {hour % 3 === 0 ? `${String(hour).padStart(2, '0')}:00` : ''}
              </div>
            ))}
          </div>

          {/* 7-Day Grid Rows */}
          {dayIndices.map((dayIndex, rowIndex) => (
            <div key={dayIndex} className="flex items-center mb-1">
              {/* Day Label */}
              <div className="w-10 text-[11px] font-medium text-slate-500 text-right pr-2.5 flex-shrink-0">
                {DAY_ORDER[rowIndex]}
              </div>

              {/* 24-Hour Cells */}
              <div className="flex flex-1 gap-1">
                {hours.map((hour) => {
                  const cell = cellLookup.get(`${dayIndex}_${hour}`) || {
                    dayOfWeek: dayIndex,
                    dayName: DAY_NAMES[dayIndex],
                    hour,
                    sentCount: 0,
                    failedCount: 0,
                    rateLimitedCount: 0,
                    successRate: 0,
                    optimalScore: 0,
                  };

                  const densityClass = getCellDensityClass(cell.sentCount, maxCount);

                  return (
                    <div
                      key={`${dayIndex}_${hour}`}
                      className={`flex-1 aspect-square rounded-sm transition-transform cursor-pointer hover:scale-125 hover:z-20 hover:shadow-sm ${densityClass}`}
                      style={{ minHeight: '16px' }}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setTooltip({
                          cell,
                          x: rect.left + rect.width / 2,
                          y: rect.top - 6,
                        });
                      }}
                      onMouseLeave={() => setTooltip(null)}
                    />
                  );
                })}
              </div>
            </div>
          ))}

          {/* Mobile Legend */}
          <div className="sm:hidden flex items-center justify-end gap-3 text-[10px] text-slate-500 mt-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-100/80 border border-slate-200/50" />
              <span>Empty</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-slate-400">Low</span>
              <div className="flex gap-0.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-100" />
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-300" />
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" />
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-700" />
              </div>
              <span className="text-slate-400">High</span>
            </div>
          </div>
        </div>
      </div>

      {/* Crisp Hover Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 bg-white border border-slate-200/90 rounded-lg p-3 text-xs shadow-lg pointer-events-none min-w-[170px] animate-in fade-in zoom-in-95 duration-100"
          style={{
            left: tooltip.x,
            top: tooltip.y,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <div className="font-semibold text-slate-900 border-b border-slate-100 pb-1 mb-1.5 flex items-center justify-between">
            <span>{tooltip.cell.dayName} @ {String(tooltip.cell.hour).padStart(2, '0')}:00</span>
          </div>
          <div className="text-slate-600 space-y-1">
            <div className="font-medium text-slate-900">
              {tooltip.cell.sentCount} {tooltip.cell.sentCount === 1 ? 'Email Sent' : 'Emails Sent'}
            </div>
            {tooltip.cell.sentCount > 0 ? (
              <>
                <div className="flex justify-between text-slate-500">
                  <span>Success Rate:</span>
                  <span className="font-semibold text-emerald-600 tabular-nums">
                    {tooltip.cell.successRate}%
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Window Score:</span>
                  <span className="font-semibold text-indigo-600 tabular-nums">
                    {tooltip.cell.optimalScore}/100
                  </span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-slate-400 text-[11px]">
                <span>Window Score:</span>
                <span className="font-medium text-slate-500 tabular-nums">
                  {tooltip.cell.optimalScore}/100
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
