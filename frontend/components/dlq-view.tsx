'use client';

/**
 * DLQView -- Dead Letter Queue inspection and retry interface.
 *
 * Displays:
 * - Summary cards (Total Failed, SMTP 429, SMTP 503, Other Errors)
 * - Table of failed jobs with expandable error stacks
 * - Per-row Retry button and global Retry All button
 * - Skeleton loading states & real-time SSE reactivity
 */

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import {
  AlertTriangle,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import { useDLQ, useRetryJob, useRetryAll } from '@/hooks/use-dlq';
import StatusBadge from '@/components/status-badge';
import EmptyState from '@/components/empty-state';
import { TableSkeleton } from '@/components/skeletons';

interface DLQViewProps {
  refreshKey?: number;
}

export default function DLQView({ refreshKey }: DLQViewProps) {
  const { snapshot, isLoading, refetch } = useDLQ();
  const { retryJob, isRetrying: isRetryingSingle } = useRetryJob();
  const { retryAll, isRetrying: isRetryingAll } = useRetryAll();

  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);

  // Refetch when refreshKey changes (triggered by SSE events)
  useEffect(() => {
    if (refreshKey) {
      refetch();
    }
  }, [refreshKey, refetch]);

  async function handleRetryOne(jobId: string) {
    setRetryingJobId(jobId);
    const success = await retryJob(jobId);
    if (success) {
      await refetch();
    }
    setRetryingJobId(null);
  }

  async function handleRetryAll() {
    const success = await retryAll();
    if (success) {
      await refetch();
    }
  }

  if (isLoading && !snapshot) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="h-6 w-12 bg-slate-100 rounded animate-pulse" />
              <div className="h-3 w-20 bg-slate-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
        <TableSkeleton columns={7} rows={5} />
      </div>
    );
  }

  if (!snapshot || snapshot.totalFailed === 0) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-12 w-12" />}
        title="No failed emails"
        description="All dispatches are healthy. Failed jobs will appear here with full error diagnostics."
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <SummaryCard label="Total Failed" value={snapshot.totalFailed} color="text-rose-700" />
        <SummaryCard label="SMTP 429" value={snapshot.smtp429Count} color="text-amber-700" />
        <SummaryCard label="SMTP 503" value={snapshot.smtp503Count} color="text-amber-700" />
        <SummaryCard label="Other Errors" value={snapshot.otherErrorsCount} color="text-slate-700" />
      </div>

      {/* Retry All Button */}
      <div className="flex justify-end">
        <button
          onClick={handleRetryAll}
          disabled={isRetryingAll}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${isRetryingAll ? 'animate-spin' : ''}`} />
          {isRetryingAll ? 'Retrying All...' : `Retry All (${snapshot.totalFailed})`}
        </button>
      </div>

      {/* Failed Jobs Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="w-8" />
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Recipient
              </th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Subject
              </th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide hidden md:table-cell">
                Error
              </th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Failed At
              </th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Retries
              </th>
              <th className="text-right py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {snapshot.jobs.map((job) => {
              const isExpanded = expandedJobId === job.id;
              const isThisRetrying = isRetryingSingle && retryingJobId === job.id;

              let formattedDate = '';
              try {
                const dateValue = job.last_failed_at || job.updated_at;
                formattedDate = format(new Date(dateValue), 'MMM d, HH:mm:ss');
              } catch {
                formattedDate = '--';
              }

              return (
                <tbody key={job.id}>
                  <tr className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                    {/* Expand Toggle */}
                    <td className="py-3 pl-3">
                      <button
                        onClick={() =>
                          setExpandedJobId(isExpanded ? null : job.id)
                        }
                        className="text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-900 font-medium truncate max-w-[180px]">
                      {job.to_email}
                    </td>
                    <td className="py-3 px-4 text-slate-700 truncate max-w-[180px]">
                      {job.subject}
                    </td>
                    <td className="py-3 px-4 text-slate-500 truncate max-w-[200px] hidden md:table-cell">
                      {job.error_message || 'Unknown error'}
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                      {formattedDate}
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        {job.retry_count}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleRetryOne(job.id)}
                        disabled={isThisRetrying}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${isThisRetrying ? 'animate-spin' : ''}`} />
                        {isThisRetrying ? 'Retrying...' : 'Retry'}
                      </button>
                    </td>
                  </tr>

                  {/* Expanded Error Stack */}
                  {isExpanded && (
                    <tr className="bg-slate-50">
                      <td colSpan={7} className="px-8 py-4">
                        <div className="text-xs">
                          <div className="flex items-center gap-2 mb-2">
                            <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                            <span className="font-semibold text-slate-900">
                              Error Diagnostics & Trace
                            </span>
                            <StatusBadge status={job.status} />
                          </div>
                          <div className="bg-white border border-slate-200 rounded-md p-3 font-mono text-slate-700 whitespace-pre-wrap break-all leading-relaxed">
                            {job.error_message || 'No error message recorded'}
                            {job.error_stack && (
                              <>
                                {'\n\n--- Stack Trace ---\n'}
                                {job.error_stack}
                              </>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Internal: Summary Card
// ---------------------------------------------------------------------------

function SummaryCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <p className={`text-xl font-semibold tabular-nums ${color}`}>{value}</p>
      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mt-0.5">
        {label}
      </p>
    </div>
  );
}
