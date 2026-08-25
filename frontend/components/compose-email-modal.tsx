'use client';

/**
 * ComposeEmailModal -- Campaign composer overlay.
 *
 * Capabilities:
 * - Sender mailbox selector (fetches registered senders + custom entry)
 * - CSV lead list upload / drag-and-drop parsing
 * - Quick-schedule time presets ("Send Now", "In 15 Min", "Tomorrow 9 AM")
 * - Smart delay and rate limit controls with input validation
 * - Clear error banners and loading indicators
 */

import { useState, useRef, type FormEvent, type ChangeEvent } from 'react';
import { X, Send, Loader2, Upload, Layers, Check } from 'lucide-react';
import { useScheduleEmails } from '@/hooks/use-emails';
import { useSenders } from '@/hooks/use-senders';
import type { CampaignSuccessDetails } from '@/components/campaign-success-modal';

interface ComposeEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (details: CampaignSuccessDetails) => void;
}

export default function ComposeEmailModal({
  isOpen,
  onClose,
  onSuccess,
}: ComposeEmailModalProps) {
  const { scheduleEmails, isSubmitting, error: submitError } = useScheduleEmails();
  const { senders } = useSenders();

  const [senderEmail, setSenderEmail] = useState<string>('');
  const [isCustomSender, setIsCustomSender] = useState<boolean>(false);
  const [subject, setSubject] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [recipients, setRecipients] = useState<string>('');
  const [startTime, setStartTime] = useState<string>('');
  const [delayBetweenEmails, setDelayBetweenEmails] = useState<number>(2);
  const [hourlyLimit, setHourlyLimit] = useState<number>(200);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [csvUploadSuccess, setCsvUploadSuccess] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  /**
   * Parses uploaded CSV or TXT lead files and extracts valid email addresses.
   */
  function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      if (!text) return;

      // Extract all email patterns using standard regex
      const emailMatches = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
      if (emailMatches && emailMatches.length > 0) {
        const uniqueEmails = Array.from(new Set(emailMatches));
        setRecipients(uniqueEmails.join('\n'));
        setCsvUploadSuccess(`Extracted ${uniqueEmails.length} lead addresses from ${file.name}`);
        setTimeout(() => setCsvUploadSuccess(null), 4000);
      } else {
        setValidationError(`No valid email addresses detected in ${file.name}`);
      }
    };
    reader.readAsText(file);
    // Reset file input value so same file can be re-selected
    event.target.value = '';
  }

  /**
   * Quick schedule preset helpers
   */
  function applyTimePreset(preset: 'now' | '15min' | 'tomorrow9am') {
    const now = new Date();
    let target = new Date();

    if (preset === 'now') {
      target = new Date(now.getTime() + 10 * 1000); // 10 seconds in future
    } else if (preset === '15min') {
      target = new Date(now.getTime() + 15 * 60 * 1000);
    } else if (preset === 'tomorrow9am') {
      target = new Date(now);
      target.setDate(target.getDate() + 1);
      target.setHours(9, 0, 0, 0);
    }

    // Format to YYYY-MM-DDTHH:mm local datetime string for input[type="datetime-local"]
    const year = target.getFullYear();
    const month = String(target.getMonth() + 1).padStart(2, '0');
    const day = String(target.getDate()).padStart(2, '0');
    const hours = String(target.getHours()).padStart(2, '0');
    const minutes = String(target.getMinutes()).padStart(2, '0');

    setStartTime(`${year}-${month}-${day}T${hours}:${minutes}`);
  }

  /**
   * Validates and submits the campaign schedule form.
   */
  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setValidationError(null);

    const resolvedSender = isCustomSender || senders.length === 0 ? senderEmail : (senderEmail || senders[0]?.email || '');

    if (!resolvedSender.trim()) {
      setValidationError('Sender email address is required.');
      return;
    }

    if (!subject.trim()) {
      setValidationError('Email subject is required.');
      return;
    }

    if (!body.trim()) {
      setValidationError('Email body content is required.');
      return;
    }

    const leadsList = recipients
      .split(/[,\n]+/)
      .map((email) => email.trim())
      .filter((email) => email.length > 0);

    if (leadsList.length === 0) {
      setValidationError('At least one recipient email address is required.');
      return;
    }

    if (!startTime) {
      setValidationError('Schedule start time is required.');
      return;
    }

    const startTimestamp = new Date(startTime).toISOString();

    const result = await scheduleEmails({
      senderEmail: resolvedSender.trim(),
      subject: subject.trim(),
      body: body.trim(),
      leads: leadsList,
      startTime: startTimestamp,
      delayBetweenEmails,
      hourlyLimit,
    });

    if (result) {
      const details: CampaignSuccessDetails = {
        totalLeads: leadsList.length,
        delayBetweenEmails,
        hourlyLimit,
        startTime: startTimestamp,
        senderEmail: resolvedSender.trim(),
      };
      setSenderEmail('');
      setSubject('');
      setBody('');
      setRecipients('');
      setStartTime('');
      setDelayBetweenEmails(2);
      setHourlyLimit(200);
      onClose();
      onSuccess(details);
    }
  }

  const displayError = validationError || submitError;
  const leadCount = recipients.split(/[,\n]+/).map(s => s.trim()).filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="relative bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-none">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 leading-tight">
                Schedule Outreach Campaign
              </h2>
              <p className="text-xs text-slate-500">Configure delivery rules, staggered delays, and target leads</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4 overflow-y-auto flex-1">
          {/* Error Banner */}
          {displayError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-md px-3 py-2">
              {displayError}
            </div>
          )}

          {/* Success Banner (CSV Upload) */}
          {csvUploadSuccess && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs rounded-md px-3 py-2 flex items-center gap-2">
              <Check className="h-4 w-4 flex-shrink-0" />
              <span>{csvUploadSuccess}</span>
            </div>
          )}

          {/* Sender Identity Selection */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
                Sender Mailbox
              </label>
              {senders.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomSender(!isCustomSender);
                    if (!isCustomSender) setSenderEmail('');
                  }}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  {isCustomSender ? 'Pick from provisioned senders' : '+ Enter custom email'}
                </button>
              )}
            </div>

            {!isCustomSender && senders.length > 0 ? (
              <select
                value={senderEmail || (senders[0]?.email ?? '')}
                onChange={(e) => setSenderEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent"
              >
                {senders.map((s) => (
                  <option key={s.id} value={s.email}>
                    {s.name} ({s.email})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="outreach@company.com (auto-provisions test SMTP)"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent"
              />
            )}
          </div>

          {/* Subject Line */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
              Subject Line
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Quick question regarding your growth workflows"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent"
            />
          </div>

          {/* Email Body */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
              Email Content
            </label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Hi there, I noticed your team is scaling outreach..."
              rows={4}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent resize-y"
            />
          </div>

          {/* Recipients / Leads with CSV Upload */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
                Recipient Leads {leadCount > 0 && <span className="text-indigo-600 tabular-nums">({leadCount})</span>}
              </label>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  <Upload className="h-3 w-3" />
                  Import CSV
                </button>
              </div>
            </div>
            <textarea
              value={recipients}
              onChange={(e) => setRecipients(e.target.value)}
              placeholder={"lead1@company.com\nlead2@company.com\nlead3@company.com"}
              rows={3}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent resize-y font-mono"
            />
          </div>

          {/* Schedule Start Time with Quick Presets */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
                Schedule Start Time
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyTimePreset('now')}
                  className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700 rounded hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Send Now
                </button>
                <button
                  type="button"
                  onClick={() => applyTimePreset('15min')}
                  className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700 rounded hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  +15 Min
                </button>
                <button
                  type="button"
                  onClick={() => applyTimePreset('tomorrow9am')}
                  className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700 rounded hover:bg-slate-200 transition-colors cursor-pointer hidden sm:inline-block"
                >
                  Tomorrow 9 AM
                </button>
              </div>
            </div>
            <input
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent"
            />
          </div>

          {/* Delay & Rate Limiting Controls */}
          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
                Inter-Email Delay (sec)
              </label>
              <input
                type="number"
                value={delayBetweenEmails}
                onChange={(e) => setDelayBetweenEmails(Math.max(1, parseInt(e.target.value, 10) || 1))}
                min={1}
                max={3600}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent tabular-nums"
              />
              <p className="text-[10px] text-slate-400 mt-1">Staggers dispatch to avoid SMTP bursts</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
                Hourly Limit / Sender
              </label>
              <input
                type="number"
                value={hourlyLimit}
                onChange={(e) => setHourlyLimit(Math.max(1, parseInt(e.target.value, 10) || 1))}
                min={1}
                max={10000}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent tabular-nums"
              />
              <p className="text-[10px] text-slate-400 mt-1">Token bucket rate limit cap</p>
            </div>
          </div>

          {/* Submit Action */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Scheduling Campaign...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Schedule {leadCount > 0 ? `${leadCount} Emails` : 'Campaign'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
