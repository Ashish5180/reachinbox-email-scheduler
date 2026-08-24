'use client';

/**
 * ReachInbox Frontend -- Email Data Hooks
 *
 * Encapsulates all email-related API interactions with manual
 * fetch-on-demand pattern (no SWR/React Query to avoid extra deps).
 *
 * Each hook manages its own loading/error/data state and exposes
 * a refetch function for imperative refresh after mutations.
 */

import { useState, useEffect, useCallback } from 'react';
import { apiGet, apiPost, apiDelete } from '@/lib/api-client';
import type {
  EmailJob,
  DashboardStats,
  PaginatedResponse,
  ScheduleEmailPayload,
  ScheduleEmailResponse,
} from '@/lib/types';

// ---------------------------------------------------------------------------
// Scheduled Emails
// ---------------------------------------------------------------------------

export function useScheduledEmails(page: number = 1, limit: number = 20) {
  const [data, setData] = useState<EmailJob[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchScheduled = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiGet<PaginatedResponse<EmailJob>>(
        `/api/emails/scheduled?page=${page}&limit=${limit}`
      );
      setData(response.data);
      setTotal(response.total);
    } catch (fetchError: unknown) {
      const message =
        fetchError instanceof Error ? fetchError.message : 'Failed to load scheduled emails';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [page, limit]);

  useEffect(() => {
    fetchScheduled();
  }, [fetchScheduled]);

  return { data, total, isLoading, error, refetch: fetchScheduled };
}

// ---------------------------------------------------------------------------
// Sent Emails
// ---------------------------------------------------------------------------

export function useSentEmails(page: number = 1, limit: number = 20) {
  const [data, setData] = useState<EmailJob[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSent = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiGet<PaginatedResponse<EmailJob>>(
        `/api/emails/sent?page=${page}&limit=${limit}`
      );
      setData(response.data);
      setTotal(response.total);
    } catch (fetchError: unknown) {
      const message =
        fetchError instanceof Error ? fetchError.message : 'Failed to load sent emails';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [page, limit]);

  useEffect(() => {
    fetchSent();
  }, [fetchSent]);

  return { data, total, isLoading, error, refetch: fetchSent };
}

// ---------------------------------------------------------------------------
// Dashboard Stats
// ---------------------------------------------------------------------------

export function useEmailStats() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiGet<{ stats: DashboardStats }>('/api/emails/stats');
      setStats(response.stats);
    } catch (fetchError: unknown) {
      const message =
        fetchError instanceof Error ? fetchError.message : 'Failed to load stats';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return { stats, isLoading, error, refetch: fetchStats };
}

// ---------------------------------------------------------------------------
// Schedule Emails (Mutation)
// ---------------------------------------------------------------------------

export function useScheduleEmails() {
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const scheduleEmails = useCallback(
    async (payload: ScheduleEmailPayload): Promise<ScheduleEmailResponse | null> => {
      setIsSubmitting(true);
      setError(null);
      try {
        const response = await apiPost<ScheduleEmailResponse>(
          '/api/emails/schedule',
          payload as unknown as Record<string, unknown>
        );
        return response;
      } catch (submitError: unknown) {
        const message =
          submitError instanceof Error ? submitError.message : 'Failed to schedule emails';
        setError(message);
        return null;
      } finally {
        setIsSubmitting(false);
      }
    },
    []
  );

  return { scheduleEmails, isSubmitting, error };
}

// ---------------------------------------------------------------------------
// Cancel Email (Mutation)
// ---------------------------------------------------------------------------

export function useCancelEmail() {
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const cancelEmail = useCallback(async (jobId: string): Promise<boolean> => {
    setIsCancelling(true);
    setError(null);
    try {
      await apiDelete(`/api/emails/${jobId}`);
      return true;
    } catch (cancelError: unknown) {
      const message =
        cancelError instanceof Error ? cancelError.message : 'Failed to cancel email';
      setError(message);
      return false;
    } finally {
      setIsCancelling(false);
    }
  }, []);

  return { cancelEmail, isCancelling, error };
}
