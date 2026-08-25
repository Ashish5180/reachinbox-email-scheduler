'use client';

/**
 * CampaignSuccessModal -- Campaign Confirmation Modal
 *
 * Appears when an email campaign is successfully submitted and queued.
 * Displays scheduling metadata, delivery parameters, and direct queue navigation.
 */

import { CheckCircle2, X } from 'lucide-react';
import { format } from 'date-fns';

export interface CampaignSuccessDetails {
  totalLeads: number;
  delayBetweenEmails: number;
  hourlyLimit: number;
  startTime: string;
  senderEmail: string;
}

interface CampaignSuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onViewQueue: () => void;
  details: CampaignSuccessDetails | null;
}

export default function CampaignSuccessModal({
  isOpen,
  onClose,
  onViewQueue,
  details,
}: CampaignSuccessModalProps) {
  if (!isOpen || !details) return null;

  let formattedStartTime = details.startTime;
  try {
    formattedStartTime = format(new Date(details.startTime), 'MMM d, yyyy · HH:mm:ss');
  } catch {
    formattedStartTime = details.startTime;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm bg-slate-900/40 transition-opacity"
        onClick={onClose}
      />

      {/* Modal Container */}
      <div className="relative bg-white border border-slate-200/80 shadow-xl rounded-2xl p-6 max-w-md w-full z-10 animate-in fade-in zoom-in-95 duration-150">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          title="Close dialog"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Icon Badge */}
        <div className="flex flex-col items-center text-center">
          <div className="bg-emerald-50 border border-emerald-200/60 p-3 rounded-full inline-flex text-emerald-600 mb-4">
            <CheckCircle2 size={28} strokeWidth={2} />
          </div>

          <h3 className="text-lg font-semibold tracking-tight text-slate-900">
            Campaign Scheduled Successfully
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-xs">
            {details.totalLeads} {details.totalLeads === 1 ? 'lead' : 'leads'} enqueued into BullMQ dispatch pipeline.
          </p>
        </div>

        {/* Campaign Metadata Summary Card */}
        <div className="mt-5 bg-slate-50 border border-slate-100 rounded-xl p-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Sender Mailbox</span>
            <span className="font-medium text-slate-900 font-mono truncate max-w-[200px]">
              {details.senderEmail}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Total Leads</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {details.totalLeads} {details.totalLeads === 1 ? 'Recipient' : 'Recipients'}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Inter-Email Delay</span>
            <span className="font-medium text-slate-900 tabular-nums">
              {details.delayBetweenEmails}s pacing
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Hourly Rate Cap</span>
            <span className="font-medium text-slate-900 tabular-nums">
              {details.hourlyLimit} emails / hr
            </span>
          </div>

          <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/60">
            <span className="text-slate-500">Initial Start Time</span>
            <span className="font-medium text-slate-900 tabular-nums">
              {formattedStartTime}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onViewQueue();
            }}
            className="flex-1 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            View Scheduled Queue
          </button>
        </div>
      </div>
    </div>
  );
}
