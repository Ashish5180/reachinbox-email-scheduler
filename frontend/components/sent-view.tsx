'use client';

/**
 * SentView -- Table of delivered and failed email dispatch history.
 *
 * Columns: Recipient, Subject, Sender, Sent At, Status, Preview.
 * Supports pagination, skeleton loading, and real-time SSE refresh.
 */

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { ExternalLink, MailCheck } from 'lucide-react';
import { useSentEmails } from '@/hooks/use-emails';
import StatusBadge from '@/components/status-badge';
import PaginationControls from '@/components/pagination-controls';
import EmptyState from '@/components/empty-state';
import { TableSkeleton } from '@/components/skeletons';

interface SentViewProps {
  refreshKey?: number;
}

export default function SentView({ refreshKey }: SentViewProps) {
  const [page, setPage] = useState<number>(1);
  const perPage = 20;

  const { data, total, isLoading, refetch } = useSentEmails(page, perPage);
  const totalPages = Math.ceil(total / perPage);

  // Refetch when refreshKey changes (triggered by SSE events)
  useEffect(() => {
    if (refreshKey) {
      refetch();
    }
  }, [refreshKey, refetch]);

  if (isLoading && data.length === 0) {
    return <TableSkeleton columns={6} rows={5} />;
  }

  if (data.length === 0) {
    return (
      <EmptyState
        icon={<MailCheck className="h-12 w-12" />}
        title="No sent emails yet"
        description="Emails will appear here after the scheduler processes and dispatches them."
      />
    );
  }

  return (
    <div>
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
                Sent At
              </th>
              <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Status
              </th>
              <th className="text-right py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Preview
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((job) => {
              let formattedDate = '';
              try {
                const dateValue = job.sent_at || job.updated_at;
                formattedDate = format(
                  new Date(dateValue),
                  'MMM d, yyyy HH:mm:ss'
                );
              } catch {
                formattedDate = '--';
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
                    {job.preview_url ? (
                      <a
                        href={job.preview_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 transition-colors"
                      >
                        <ExternalLink className="h-3 w-3" />
                        View
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">--</span>
                    )}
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
