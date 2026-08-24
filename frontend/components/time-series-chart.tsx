'use client';

/**
 * TimeSeriesChart -- 24-hour stacked bar chart using Recharts.
 *
 * Visualizes Sent, Failed, Rate-Limited, and Scheduled counts per hour.
 */

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import type { TimeSeriesBucket } from '@/lib/types';

interface TimeSeriesChartProps {
  data: TimeSeriesBucket[];
}

export default function TimeSeriesChart({ data }: TimeSeriesChartProps) {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-slate-400">
        No time-series data available
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide mb-4">
        24-Hour Delivery Activity
      </h3>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart
          data={data}
          margin={{ top: 4, right: 8, left: -12, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="hour"
            tick={{ fontSize: 11, fill: '#64748B' }}
            axisLine={{ stroke: '#E2E8F0' }}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#64748B' }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: '8px',
              fontSize: '12px',
              boxShadow: 'none',
            }}
            labelStyle={{ fontWeight: 600, color: '#0F172A' }}
          />
          <Legend
            iconType="square"
            iconSize={10}
            wrapperStyle={{ fontSize: '12px', color: '#64748B' }}
          />
          <Bar
            dataKey="sent"
            name="Sent"
            fill="#10B981"
            radius={[2, 2, 0, 0]}
            stackId="stack"
          />
          <Bar
            dataKey="failed"
            name="Failed"
            fill="#F43F5E"
            radius={[2, 2, 0, 0]}
            stackId="stack"
          />
          <Bar
            dataKey="rate_limited"
            name="Rate Limited"
            fill="#F59E0B"
            radius={[2, 2, 0, 0]}
            stackId="stack"
          />
          <Bar
            dataKey="scheduled"
            name="Scheduled"
            fill="#38BDF8"
            radius={[2, 2, 0, 0]}
            stackId="stack"
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
