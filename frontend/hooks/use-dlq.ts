'use client';

/**
 * ReachInbox Frontend -- Dead Letter Queue Hooks
 *
 * Manages fetching the DLQ snapshot and retrying individual or all failed jobs.
 */

import { useState, useEffect, useCallback } from 'react';
import { apiGet, apiPost } from '@/lib/api-client';
import type { DLQSnapshot } from '@/lib/types';

// ---------------------------------------------------------------------------
// DLQ Snapshot
// ---------------------------------------------------------------------------

export function useDLQ() {
  const [snapshot, setSnapshot] = useState<DLQSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDLQ = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiGet<DLQSnapshot>('/api/emails/dlq');
      setSnapshot(response);
    } catch (fetchError: unknown) {
      const message =
        fetchError instanceof Error ? fetchError.message : 'Failed to load DLQ data';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDLQ();
  }, [fetchDLQ]);

  return { snapshot, isLoading, error, refetch: fetchDLQ };
}

// ---------------------------------------------------------------------------
// Single Job Retry (Mutation)
// ---------------------------------------------------------------------------

export function useRetryJob() {
  const [isRetrying, setIsRetrying] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const retryJob = useCallback(async (jobId: string): Promise<boolean> => {
    setIsRetrying(true);
    setError(null);
    try {
      await apiPost(`/api/emails/${jobId}/retry`);
      return true;
    } catch (retryError: unknown) {
      const message =
        retryError instanceof Error ? retryError.message : 'Retry failed';
      setError(message);
      return false;
    } finally {
      setIsRetrying(false);
    }
  }, []);

  return { retryJob, isRetrying, error };
}

// ---------------------------------------------------------------------------
// Bulk Retry All (Mutation)
// ---------------------------------------------------------------------------

export function useRetryAll() {
  const [isRetrying, setIsRetrying] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const retryAll = useCallback(async (): Promise<boolean> => {
    setIsRetrying(true);
    setError(null);
    try {
      await apiPost('/api/emails/dlq/retry-all');
      return true;
    } catch (retryError: unknown) {
      const message =
        retryError instanceof Error ? retryError.message : 'Bulk retry failed';
      setError(message);
      return false;
    } finally {
      setIsRetrying(false);
    }
  }, []);

  return { retryAll, isRetrying, error };
}
