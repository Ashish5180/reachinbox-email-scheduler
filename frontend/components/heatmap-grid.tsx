'use client';

/**
 * HeatmapGrid -- 7x24 temporal heatmap showing optimal sending windows.
 *
 * Rows: Days of week (Mon-Sun). Columns: Hours (0-23).
 * Cell color intensity maps to the optimalScore (0=white, 100=indigo-600).
 * Hover tooltip shows day, hour, sent count, success rate, and optimal score.
 */

import { useState } from 'react';
import type { HeatmapCell } from '@/lib/types';

interface HeatmapGridProps {
  data: HeatmapCell[];
}

/**
 * Converts an optimalScore (0-100) to an interpolated indigo color.
 * Uses opacity scaling on a fixed indigo-600 base.
 */
function scoreToColor(score: number): string {
  if (score === 0) return '#F8FAFC'; // Slate-50 for zero activity
  const opacity = Math.max(0.08, score / 100);
  // Convert #4F46E5 (indigo-600) to rgba
  return `rgba(79, 70, 229, ${opacity})`;
}

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function HeatmapGrid({ data }: HeatmapGridProps) {
  const [tooltip, setTooltip] = useState<{
    cell: HeatmapCell;
    x: number;
    y: number;
  } | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-sm text-slate-400">
        No heatmap data available
      </div>
    );
  }

  // Build a lookup map for O(1) cell access: key = "dayOfWeek_hour"
  const cellLookup = new Map<string, HeatmapCell>();
  for (const cell of data) {
    cellLookup.set(`${cell.dayOfWeek}_${cell.hour}`, cell);
  }

  // Reorder: dayOfWeek 1=Mon ... 6=Sat, 0=Sun -> Mon first, Sun last
  const dayIndices = [1, 2, 3, 4, 5, 6, 0];
  const hours = Array.from({ length: 24 }, (_, i) => i);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide mb-4">
        Optimal Send-Time Heatmap (7-Day)
      </h3>

      <div className="relative overflow-x-auto">
        <div className="min-w-[600px]">
          {/* Hour Labels */}
          <div className="flex ml-10 mb-1">
            {hours.map((hour) => (
              <div
                key={hour}
                className="flex-1 text-center text-[10px] text-slate-400 tabular-nums"
              >
                {hour % 3 === 0 ? `${String(hour).padStart(2, '0')}` : ''}
              </div>
            ))}
          </div>

          {/* Grid Rows */}
          {dayIndices.map((dayIndex, rowIndex) => (
            <div key={dayIndex} className="flex items-center mb-0.5">
              {/* Day Label */}
              <div className="w-10 text-[11px] font-medium text-slate-500 text-right pr-2 flex-shrink-0">
                {DAY_ORDER[rowIndex]}
              </div>

              {/* Cells */}
              <div className="flex flex-1 gap-0.5">
                {hours.map((hour) => {
                  const cell = cellLookup.get(`${dayIndex}_${hour}`);
                  const score = cell?.optimalScore || 0;

                  return (
                    <div
                      key={`${dayIndex}_${hour}`}
                      className="flex-1 aspect-square rounded-sm cursor-default transition-all hover:ring-1 hover:ring-indigo-400"
                      style={{ backgroundColor: scoreToColor(score), minHeight: '14px' }}
                      onMouseEnter={(e) => {
                        if (cell) {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setTooltip({
                            cell,
                            x: rect.left + rect.width / 2,
                            y: rect.top - 4,
                          });
                        }
                      }}
                      onMouseLeave={() => setTooltip(null)}
                    />
                  );
                })}
              </div>
            </div>
          ))}

          {/* Color Legend */}
          <div className="flex items-center justify-end gap-2 mt-3">
            <span className="text-[10px] text-slate-400">Low</span>
            <div className="flex gap-0.5">
              {[0, 20, 40, 60, 80, 100].map((score) => (
                <div
                  key={score}
                  className="w-3 h-3 rounded-sm"
                  style={{ backgroundColor: scoreToColor(score) }}
                />
              ))}
            </div>
            <span className="text-[10px] text-slate-400">High</span>
          </div>
        </div>
      </div>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 bg-white border border-slate-200 rounded-md px-3 py-2 text-xs pointer-events-none"
          style={{
            left: tooltip.x,
            top: tooltip.y,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <div className="font-semibold text-slate-900">
            {tooltip.cell.dayName}, {String(tooltip.cell.hour).padStart(2, '0')}:00
          </div>
          <div className="text-slate-500 mt-1 space-y-0.5">
            <div>Sent: {tooltip.cell.sentCount}</div>
            <div>Success: {tooltip.cell.successRate}%</div>
            <div>Score: {tooltip.cell.optimalScore}/100</div>
          </div>
        </div>
      )}
    </div>
  );
}
