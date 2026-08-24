'use client';

/**
 * AnalyticsView -- Dashboard analytics tab combining time-series chart and heatmap.
 */

import { Loader2 } from 'lucide-react';
import { useTimeSeries, useHeatmap } from '@/hooks/use-analytics';
import TimeSeriesChart from '@/components/time-series-chart';
import HeatmapGrid from '@/components/heatmap-grid';

export default function AnalyticsView() {
  const {
    data: timeSeriesData,
    isLoading: tsLoading,
  } = useTimeSeries();

  const {
    data: heatmapData,
    isLoading: hmLoading,
  } = useHeatmap();

  const isLoading = tsLoading || hmLoading;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 text-slate-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <TimeSeriesChart data={timeSeriesData} />
      <HeatmapGrid data={heatmapData} />
    </div>
  );
}
