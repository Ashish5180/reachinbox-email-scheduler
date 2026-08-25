'use client';

/**
 * Skeleton Loaders
 *
 * Implements smooth `animate-pulse` placeholder blocks matching
 * exact table and card dimensions to prevent Cumulative Layout Shift (CLS).
 */

interface TableSkeletonProps {
  columns: number;
  rows?: number;
}

/**
 * Renders a full table skeleton with header row and pulsed body rows.
 */
export function TableSkeleton({ columns, rows = 5 }: TableSkeletonProps) {
  return (
    <div className="w-full">
      {/* Skeleton Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200">
              {Array.from({ length: columns }).map((_, index) => (
                <th key={index} className="py-3 px-4 text-left">
                  <div className="h-3.5 bg-slate-200/80 rounded-md animate-pulse w-20" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, rowIndex) => (
              <tr key={rowIndex} className="border-b border-slate-100">
                {Array.from({ length: columns }).map((_, colIndex) => (
                  <td key={colIndex} className="py-3.5 px-4">
                    <div
                      className={`h-4 bg-slate-100 rounded-md animate-pulse ${
                        colIndex === 0
                          ? 'w-32'
                          : colIndex === 1
                          ? 'w-44'
                          : colIndex === columns - 1
                          ? 'w-16 ml-auto'
                          : 'w-24'
                      }`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar Skeleton */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-100 mt-2">
        <div className="h-8 bg-slate-100 rounded-md animate-pulse w-24" />
        <div className="h-4 bg-slate-100 rounded-md animate-pulse w-28" />
        <div className="h-8 bg-slate-100 rounded-md animate-pulse w-20" />
      </div>
    </div>
  );
}

/**
 * StatCard Skeleton matching StatCard dimensions
 */
export function StatCardSkeleton() {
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

/**
 * Analytics Charts Skeleton (Stacked Bar + Heatmap Grid)
 */
export function AnalyticsChartSkeleton() {
  return (
    <div className="space-y-6">
      {/* TimeSeries Chart Skeleton */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="h-4 w-48 bg-slate-200/80 rounded-md animate-pulse" />
        <div className="h-64 bg-slate-50 border border-slate-100 rounded-md p-4 flex items-end gap-3 animate-pulse">
          {Array.from({ length: 24 }).map((_, i) => (
            <div
              key={i}
              className="flex-1 bg-slate-200/60 rounded-t-sm"
              style={{ height: `${Math.max(15, ((i * 17) % 80) + 20)}%` }}
            />
          ))}
        </div>
      </div>

      {/* Heatmap Grid Skeleton */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="h-4 w-56 bg-slate-200/80 rounded-md animate-pulse" />
        <div className="space-y-1.5 animate-pulse">
          {Array.from({ length: 7 }).map((_, row) => (
            <div key={row} className="flex gap-1">
              <div className="w-8 h-4 bg-slate-100 rounded mr-2" />
              {Array.from({ length: 24 }).map((_, col) => (
                <div key={col} className="flex-1 aspect-square bg-slate-100 rounded-sm" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
