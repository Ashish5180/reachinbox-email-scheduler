'use client';

/**
 * ReachInbox Frontend -- Analytics Data Hooks
 *
 * Fetches time-series and heatmap data from the backend analytics endpoints.
 */

import { useState, useEffect, useCallback } from 'react';
import { apiGet } from '@/lib/api-client';
import type { TimeSeriesBucket, HeatmapCell } from '@/lib/types';

// ---------------------------------------------------------------------------
// 24-Hour Time Series
// ---------------------------------------------------------------------------

export function useTimeSeries() {
  const [data, setData] = useState<TimeSeriesBucket[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTimeSeries = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiGet<{ timeseries: TimeSeriesBucket[] }>(
        '/api/emails/analytics/timeseries'
      );
      setData(response.timeseries);
    } catch (fetchError: unknown) {
      const message =
        fetchError instanceof Error ? fetchError.message : 'Failed to load time series data';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTimeSeries();
  }, [fetchTimeSeries]);

  return { data, isLoading, error, refetch: fetchTimeSeries };
}

// ---------------------------------------------------------------------------
// 7x24 Heatmap
// ---------------------------------------------------------------------------

export function useHeatmap() {
  const [data, setData] = useState<HeatmapCell[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHeatmap = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiGet<{ heatmap: HeatmapCell[] }>(
        '/api/emails/analytics/heatmap'
      );
      setData(response.heatmap);
    } catch (fetchError: unknown) {
      const message =
        fetchError instanceof Error ? fetchError.message : 'Failed to load heatmap data';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHeatmap();
  }, [fetchHeatmap]);

  return { data, isLoading, error, refetch: fetchHeatmap };
}
