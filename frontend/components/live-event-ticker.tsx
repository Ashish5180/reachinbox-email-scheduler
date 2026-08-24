'use client';

/**
 * LiveEventTicker -- Real-time SSE event feed strip.
 *
 * Renders a collapsible bottom strip showing the latest SSE events
 * with colored indicators, event type, recipient, and relative timestamp.
 */

import { useState } from 'react';
import { format } from 'date-fns';
import { ChevronUp, ChevronDown, Activity } from 'lucide-react';
import type { SSEEvent } from '@/lib/types';

interface LiveEventTickerProps {
  events: SSEEvent[];
}

const EVENT_TYPE_STYLES: Record<string, { dot: string; label: string }> = {
  'job:scheduled': { dot: 'bg-amber-400', label: 'Scheduled' },
  'job:processing': { dot: 'bg-sky-400', label: 'Processing' },
  'job:completed': { dot: 'bg-emerald-500', label: 'Sent' },
  'job:failed': { dot: 'bg-rose-500', label: 'Failed' },
  'job:rate_limited': { dot: 'bg-amber-500', label: 'Rate Limited' },
  'job:retried': { dot: 'bg-indigo-500', label: 'Retried' },
  'job:cancelled': { dot: 'bg-slate-400', label: 'Cancelled' },
  'stats:updated': { dot: 'bg-slate-400', label: 'Stats Updated' },
};

export default function LiveEventTicker({ events }: LiveEventTickerProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  const displayedEvents = isExpanded ? events : events.slice(0, 5);

  if (events.length === 0) return null;

  return (
    <div className="border-t border-slate-200 bg-white">
      {/* Toggle Header */}
      <button
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5" />
          <span>Live Event Feed</span>
          <span className="tabular-nums text-slate-400">({events.length})</span>
        </div>
        {isExpanded ? (
          <ChevronDown className="h-4 w-4" />
        ) : (
          <ChevronUp className="h-4 w-4" />
        )}
      </button>

      {/* Event List */}
      <div
        className={`overflow-hidden transition-all duration-200 ${
          isExpanded ? 'max-h-64' : 'max-h-32'
        }`}
      >
        <div className="px-4 sm:px-6 lg:px-8 pb-3 space-y-1 overflow-y-auto max-h-60">
          {displayedEvents.map((event, index) => {
            const style = EVENT_TYPE_STYLES[event.type] || {
              dot: 'bg-slate-300',
              label: event.type,
            };
            const eventData = event.data || {};
            const recipient =
              (eventData.toEmail as string) || (eventData.jobId as string) || '';

            let formattedTime = '';
            try {
              formattedTime = format(new Date(event.timestamp), 'HH:mm:ss');
            } catch {
              formattedTime = '--:--:--';
            }

            return (
              <div
                key={`${event.timestamp}-${index}`}
                className="flex items-center gap-2.5 text-xs py-1"
              >
                <span className={`h-1.5 w-1.5 rounded-full flex-shrink-0 ${style.dot}`} />
                <span className="font-medium text-slate-700 w-20 flex-shrink-0">
                  {style.label}
                </span>
                <span className="text-slate-500 truncate flex-1">{recipient}</span>
                <span className="text-slate-400 tabular-nums flex-shrink-0">
                  {formattedTime}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
