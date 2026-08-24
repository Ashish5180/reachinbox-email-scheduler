'use client';

/**
 * PaginationControls -- Previous/Next pagination with page counter.
 */

import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationControlsProps {
  page: number;
  totalPages: number;
  onPageChange: (newPage: number) => void;
}

export default function PaginationControls({
  page,
  totalPages,
  onPageChange,
}: PaginationControlsProps) {
  if (totalPages <= 1) return null;

  const canGoPrevious = page > 1;
  const canGoNext = page < totalPages;

  return (
    <div className="flex items-center justify-between pt-4 border-t border-slate-100">
      <button
        onClick={() => onPageChange(page - 1)}
        disabled={!canGoPrevious}
        className={`
          flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
          border border-slate-200 transition-colors cursor-pointer
          ${
            canGoPrevious
              ? 'text-slate-700 hover:bg-slate-50'
              : 'text-slate-300 cursor-not-allowed'
          }
        `}
      >
        <ChevronLeft className="h-4 w-4" />
        Previous
      </button>

      <span className="text-sm text-slate-500 tabular-nums">
        Page {page} of {totalPages}
      </span>

      <button
        onClick={() => onPageChange(page + 1)}
        disabled={!canGoNext}
        className={`
          flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md
          border border-slate-200 transition-colors cursor-pointer
          ${
            canGoNext
              ? 'text-slate-700 hover:bg-slate-50'
              : 'text-slate-300 cursor-not-allowed'
          }
        `}
      >
        Next
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
