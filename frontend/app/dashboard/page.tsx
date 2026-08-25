'use client';

/**
 * Dashboard Page -- Main application view.
 *
 * Assembles Navbar, TabBar, KPI stat cards, tab views (Scheduled, Sent,
 * Analytics, DLQ), Compose modal, Senders modal, Campaign Success confirmation modal,
 * and LiveEventTicker.
 *
 * Features zero-refresh real-time reactivity: automatically updates stats and
 * active queue views whenever background SSE telemetry events arrive.
 */

import { useState, useCallback, useEffect } from 'react';
import {
  Clock,
  MailCheck,
  AlertTriangle,
  ShieldAlert,
  Plus,
  Mail,
} from 'lucide-react';
import { useEmailStats } from '@/hooks/use-emails';
import { useSSE } from '@/hooks/use-sse';
import Navbar from '@/components/navbar';
import TabBar from '@/components/tab-bar';
import StatCard from '@/components/stat-card';
import ScheduledView from '@/components/scheduled-view';
import SentView from '@/components/sent-view';
import AnalyticsView from '@/components/analytics-view';
import DLQView from '@/components/dlq-view';
import ComposeEmailModal from '@/components/compose-email-modal';
import SendersModal from '@/components/senders-modal';
import CampaignSuccessModal, {
  type CampaignSuccessDetails,
} from '@/components/campaign-success-modal';
import LiveEventTicker from '@/components/live-event-ticker';

type DashboardTab = 'scheduled' | 'sent' | 'analytics' | 'dlq';

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('scheduled');
  const [isComposeOpen, setIsComposeOpen] = useState<boolean>(false);
  const [isSendersOpen, setIsSendersOpen] = useState<boolean>(false);
  const [isSuccessOpen, setIsSuccessOpen] = useState<boolean>(false);
  const [successDetails, setSuccessDetails] = useState<CampaignSuccessDetails | null>(null);
  const [refreshKey, setRefreshKey] = useState<number>(0);

  const { stats, isLoading: statsLoading, refetch: refetchStats } = useEmailStats();
  const { events, eventSeq, connectionStatus } = useSSE(true);

  /**
   * Real-time zero-refresh reactivity:
   * Whenever SSE receives a dispatch or state change, silently refetch stats and active views.
   */
  useEffect(() => {
    if (eventSeq > 0) {
      setRefreshKey((prev) => prev + 1);
      refetchStats();
    }
  }, [eventSeq, refetchStats]);

  /**
   * Called when a compose submission succeeds.
   * Shows confirmation modal, increments refresh key, and switches to scheduled queue.
   */
  const handleComposeSuccess = useCallback(
    (details: CampaignSuccessDetails) => {
      setSuccessDetails(details);
      setIsSuccessOpen(true);
      setRefreshKey((prev) => prev + 1);
      refetchStats();
    },
    [refetchStats]
  );

  // Parse stat values from backend string format
  const scheduledCount = parseInt(stats?.scheduled_count || '0', 10);
  const sentCount = parseInt(stats?.sent_count || '0', 10);
  const failedCount = parseInt(stats?.failed_count || '0', 10);
  const rateLimitedCount = parseInt(stats?.rate_limited_count || '0', 10);

  const tabs = [
    { key: 'scheduled', label: 'Scheduled', count: scheduledCount },
    { key: 'sent', label: 'Sent', count: sentCount },
    { key: 'analytics', label: 'Analytics' },
    { key: 'dlq', label: 'Failed (DLQ)', count: failedCount },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Navigation Bar */}
      <Navbar connectionStatus={connectionStatus} />

      {/* Tab Navigation with Action Buttons */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <TabBar
            tabs={tabs}
            activeTab={activeTab}
            onTabChange={(key) => setActiveTab(key as DashboardTab)}
          />

          <div className="hidden sm:flex items-center gap-2 py-2">
            <button
              onClick={() => setIsSendersOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Mail className="h-3.5 w-3.5 text-slate-500" />
              Mailboxes
            </button>
            <button
              onClick={() => setIsComposeOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-md hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Compose Email
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* KPI Stats Row with Skeletons */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatCard
              label="Scheduled"
              value={scheduledCount}
              icon={<Clock className="h-5 w-5" />}
              accentColor="text-amber-700"
              isLoading={statsLoading && !stats}
            />
            <StatCard
              label="Sent"
              value={sentCount}
              icon={<MailCheck className="h-5 w-5" />}
              accentColor="text-emerald-700"
              isLoading={statsLoading && !stats}
            />
            <StatCard
              label="Failed"
              value={failedCount}
              icon={<AlertTriangle className="h-5 w-5" />}
              accentColor="text-rose-700"
              isLoading={statsLoading && !stats}
            />
            <StatCard
              label="Rate Limited"
              value={rateLimitedCount}
              icon={<ShieldAlert className="h-5 w-5" />}
              accentColor="text-amber-600"
              isLoading={statsLoading && !stats}
            />
          </div>

          {/* Active Tab Content */}
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="p-4 sm:p-6">
              {activeTab === 'scheduled' && (
                <ScheduledView refreshKey={refreshKey} />
              )}
              {activeTab === 'sent' && (
                <SentView refreshKey={refreshKey} />
              )}
              {activeTab === 'analytics' && (
                <AnalyticsView refreshKey={refreshKey} />
              )}
              {activeTab === 'dlq' && (
                <DLQView refreshKey={refreshKey} />
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Live Event Ticker */}
      <LiveEventTicker events={events} />

      {/* Mobile Floating Action Button */}
      <button
        onClick={() => setIsComposeOpen(true)}
        className="sm:hidden fixed bottom-16 right-5 z-30 flex items-center justify-center h-12 w-12 text-white bg-indigo-600 rounded-full hover:bg-indigo-700 transition-colors cursor-pointer shadow-lg"
        title="Compose new email campaign"
      >
        <Plus className="h-5 w-5" />
      </button>

      {/* Compose Campaign Modal */}
      <ComposeEmailModal
        isOpen={isComposeOpen}
        onClose={() => setIsComposeOpen(false)}
        onSuccess={handleComposeSuccess}
      />

      {/* Campaign Success Confirmation Modal */}
      <CampaignSuccessModal
        isOpen={isSuccessOpen}
        onClose={() => setIsSuccessOpen(false)}
        onViewQueue={() => setActiveTab('scheduled')}
        details={successDetails}
      />

      {/* Senders Management Modal */}
      <SendersModal
        isOpen={isSendersOpen}
        onClose={() => setIsSendersOpen(false)}
      />
    </div>
  );
}
