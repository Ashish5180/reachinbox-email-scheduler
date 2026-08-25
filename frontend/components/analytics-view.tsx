'use client';

/**
 * AnalyticsView -- Dashboard analytics tab combining time-series chart and heatmap.
 * Supports skeleton loading states and real-time SSE reactivity.
 */

import { useEffect } from 'react';
import { useTimeSeries, useHeatmap } from '@/hooks/use-analytics';
import TimeSeriesChart from '@/components/time-series-chart';
import HeatmapGrid from '@/components/heatmap-grid';
import { AnalyticsChartSkeleton } from '@/components/skeletons';

interface AnalyticsViewProps {
  refreshKey?: number;
}

export default function AnalyticsView({ refreshKey }: AnalyticsViewProps) {
  const {
    data: timeSeriesData,
    isLoading: tsLoading,
    refetch: refetchTS,
  } = useTimeSeries();

  const {
    data: heatmapData,
    isLoading: hmLoading,
    refetch: refetchHeatmap,
  } = useHeatmap();

  // Refetch when refreshKey changes (triggered by SSE events)
  useEffect(() => {
    if (refreshKey) {
      refetchTS();
      refetchHeatmap();
    }
  }, [refreshKey, refetchTS, refetchHeatmap]);

  const isLoading = (tsLoading || hmLoading) && timeSeriesData.length === 0;

  if (isLoading) {
    return <AnalyticsChartSkeleton />;
  }

  return (
    <div className="space-y-6">
      <TimeSeriesChart data={timeSeriesData} />
      <HeatmapGrid data={heatmapData} />
    </div>
  );
}
