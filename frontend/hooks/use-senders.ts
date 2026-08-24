'use client';

/**
 * ReachInbox Frontend -- Sender Identity Hooks
 *
 * Fetches the list of configured sending identities and provides
 * a mutation to auto-provision new Ethereal SMTP mailboxes.
 */

import { useState, useEffect, useCallback } from 'react';
import { apiGet, apiPost } from '@/lib/api-client';
import type { SenderIdentity, CreateSenderResponse } from '@/lib/types';

// ---------------------------------------------------------------------------
// Sender List
// ---------------------------------------------------------------------------

export function useSenders() {
  const [senders, setSenders] = useState<SenderIdentity[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSenders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiGet<{ senders: SenderIdentity[] }>('/api/senders');
      setSenders(response.senders);
    } catch (fetchError: unknown) {
      const message =
        fetchError instanceof Error ? fetchError.message : 'Failed to load senders';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSenders();
  }, [fetchSenders]);

  return { senders, isLoading, error, refetch: fetchSenders };
}

// ---------------------------------------------------------------------------
// Create Sender (Mutation)
// ---------------------------------------------------------------------------

export function useCreateSender() {
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const createSender = useCallback(
    async (name: string, email: string): Promise<CreateSenderResponse | null> => {
      setIsCreating(true);
      setError(null);
      try {
        const response = await apiPost<CreateSenderResponse>('/api/senders', {
          name,
          email,
        });
        return response;
      } catch (createError: unknown) {
        const message =
          createError instanceof Error ? createError.message : 'Failed to create sender';
        setError(message);
        return null;
      } finally {
        setIsCreating(false);
      }
    },
    []
  );

  return { createSender, isCreating, error };
}
