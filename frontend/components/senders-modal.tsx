'use client';

/**
 * SendersModal -- Management modal for SMTP sending identities.
 *
 * Allows users to:
 * - View existing configured senders (name, email, creation date)
 * - Auto-provision new test mailboxes with isolated Ethereal SMTP credentials
 * - Copy credentials and open Ethereal inbox previews
 */

import { useState, type FormEvent } from 'react';
import { X, Mail, Plus, ExternalLink, Loader2, Check, Copy } from 'lucide-react';
import { useSenders, useCreateSender } from '@/hooks/use-senders';
import { format } from 'date-fns';

interface SendersModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SendersModal({ isOpen, onClose }: SendersModalProps) {
  const { senders, isLoading, refetch } = useSenders();
  const { createSender, isCreating, error: createError } = useCreateSender();

  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(false);
  const [senderName, setSenderName] = useState<string>('');
  const [senderEmail, setSenderEmail] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleCreateSender(event: FormEvent) {
    event.preventDefault();
    if (!senderName.trim() || !senderEmail.trim()) return;

    const result = await createSender(senderName.trim(), senderEmail.trim());
    if (result) {
      setSenderName('');
      setSenderEmail('');
      setIsCreatingNew(false);
      await refetch();
    }
  }

  function copyToClipboard(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="relative bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-none">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 leading-tight">
                Sending Identities
              </h2>
              <p className="text-xs text-slate-500">Configured SMTP mailboxes and auto-provisioned test identities</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {/* Action Bar */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
              Active Mailboxes ({senders.length})
            </span>
            {!isCreatingNew && (
              <button
                onClick={() => setIsCreatingNew(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Mailbox
              </button>
            )}
          </div>

          {/* Creation Form */}
          {isCreatingNew && (
            <form onSubmit={handleCreateSender} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Provision New Sender Identity</span>
                <button
                  type="button"
                  onClick={() => setIsCreatingNew(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {createError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded p-2">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Display Name</label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Alex Rivers (Sales Outreach)"
                  required
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Email Address</label>
                <input
                  type="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="alex.rivers@company.test"
                  required
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <button
                type="submit"
                disabled={isCreating}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isCreating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Auto-Provision Mailbox
              </button>
            </form>
          )}

          {/* Senders List */}
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 text-slate-400 animate-spin" />
            </div>
          ) : senders.length === 0 ? (
            <div className="text-center py-8 border border-dashed border-slate-200 rounded-lg">
              <p className="text-xs text-slate-500">No senders provisioned yet.</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Add a mailbox above or schedule a campaign to auto-create one.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {senders.map((sender) => {
                let formattedDate = '';
                try {
                  formattedDate = format(new Date(sender.created_at), 'MMM d, yyyy');
                } catch {
                  formattedDate = '--';
                }

                return (
                  <div key={sender.id} className="p-3 flex items-center justify-between hover:bg-slate-50/50">
                    <div className="min-w-0 pr-3">
                      <p className="text-xs font-semibold text-slate-900 truncate">{sender.name}</p>
                      <p className="text-[11px] text-slate-500 truncate font-mono">{sender.email}</p>
                      <span className="text-[10px] text-slate-400">Created: {formattedDate}</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => copyToClipboard(sender.email, sender.id)}
                        className="p-1.5 text-slate-400 hover:text-slate-600 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                        title="Copy email address"
                      >
                        {copiedId === sender.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>

                      <a
                        href="https://ethereal.email/messages"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-indigo-600 hover:text-indigo-700 rounded hover:bg-indigo-50 transition-colors"
                        title="Open Ethereal Webmail"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
