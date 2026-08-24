'use client';

/**
 * StatusBadge -- Renders a lifecycle status chip with design-token-governed colors.
 *
 * Maps each JobLifecycleStatus to a specific background, text, and border
 * combination per the design system specification.
 */

import type { JobLifecycleStatus } from '@/lib/types';

const STATUS_STYLE_MAP: Record<
  JobLifecycleStatus,
  { bg: string; text: string; border: string; label: string }
> = {
  scheduled: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    label: 'SCHEDULED',
  },
  processing: {
    bg: 'bg-sky-50',
    text: 'text-sky-700',
    border: 'border-sky-200',
    label: 'PROCESSING',
  },
  sent: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    label: 'SENT',
  },
  failed: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    label: 'FAILED',
  },
  rate_limited: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    label: 'RATE LIMITED',
  },
  throttled_backoff: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    label: 'THROTTLED',
  },
  cancelled: {
    bg: 'bg-slate-50',
    text: 'text-slate-500',
    border: 'border-slate-200',
    label: 'CANCELLED',
  },
};

interface StatusBadgeProps {
  status: JobLifecycleStatus;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const style = STATUS_STYLE_MAP[status] || STATUS_STYLE_MAP.scheduled;

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold tracking-wide ${style.bg} ${style.text} ${style.border}`}
    >
      {style.label}
    </span>
  );
}
