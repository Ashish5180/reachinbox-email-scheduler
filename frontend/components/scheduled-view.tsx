'use client';

/**
 * ScheduledView -- Table of pending email dispatch jobs.
 *
 * Columns: Recipient, Subject, Sender, Scheduled At, Status, Actions.
 * Supports pagination and per-row cancel action.
 */

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Trash2, Clock, Loader2 } from 'lucide-react';
import { useScheduledEmails, useCancelEmail } from '@/hooks/use-emails';
import StatusBadge from '@/components/status-badge';
import PaginationControls from '@/components/pagination-controls';
import EmptyState from '@/components/empty-state';

interface ScheduledViewProps {
  refreshKey?: number;
}

export default function ScheduledView({ refreshKey }: ScheduledViewProps) {
  const [page, setPage] = useState<number>(1);
  const perPage = 20;

  const { data, total, isLoading, refetch } = useScheduledEmails(page, perPage);
  const { cancelEmail, isCancelling } = useCancelEmail();
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const totalPages = Math.ceil(total / perPage);

  // Refetch when refreshKey changes (triggered by compose success)
  useEffect(() => {
    if (refreshKey) {
      refetch();
    }
  }, [refreshKey, refetch]);

  async function handleCancel(jobId: string) {
    setCancellingId(jobId);
    const success = await cancelEmail(jobId);
    if (success) {
      await refetch();
    }
    setCancellingId(null);
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 text-slate-400 animate-spin" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <EmptyState
        icon={<Clock className="h-12 w-12" />}
        title="No scheduled emails"
        description="Schedule a campaign to see pending emails here. Use the compose button to get started."
      />
    );
  }

  return (
    <div>
      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Recipient
              </th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Subject
              </th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide hidden md:table-cell">
                Sender
              </th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Scheduled At
              </th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Status
              </th>
              <th className="text-right py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((job) => {
              let formattedDate = '';
              try {
                formattedDate = format(
                  new Date(job.scheduled_at),
                  'MMM d, yyyy HH:mm'
                );
              } catch {
                formattedDate = String(job.scheduled_at);
              }

              return (
                <tr
                  key={job.id}
                  className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors"
                >
                  <td className="py-3 px-4 text-slate-900 font-medium truncate max-w-[200px]">
                    {job.to_email}
                  </td>
                  <td className="py-3 px-4 text-slate-700 truncate max-w-[200px]">
                    {job.subject}
                  </td>
                  <td className="py-3 px-4 text-slate-500 hidden md:table-cell truncate max-w-[160px]">
                    {job.sender_email || '--'}
                  </td>
                  <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                    {formattedDate}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={job.status} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => handleCancel(job.id)}
                      disabled={isCancelling && cancellingId === job.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {isCancelling && cancellingId === job.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Trash2 className="h-3 w-3" />
                      )}
                      Cancel
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <PaginationControls
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
      />
    </div>
  );
}
