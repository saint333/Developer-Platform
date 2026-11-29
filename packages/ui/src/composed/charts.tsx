"use client";

import {
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Line,
  LineChart as RechartsLineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReactElement } from "react";

export type ChartSeries = {
  key: string;
  label: string;
  /** Por defecto usa la paleta del tema. */
  color?: string;
};

export type ChartPoint = Record<string, string | number>;

export type ChartProps = {
  data: ChartPoint[];
  series: ChartSeries[];
  /** Clave del eje X en cada punto. */
  xKey: string;
  height?: number;
  className?: string;
};

const palette = ["var(--primary)", "var(--info)", "var(--success)", "var(--warning)"];

const axisProps = {
  stroke: "var(--muted-foreground)",
  fontSize: 12,
  tickLine: false,
  axisLine: false,
} as const;

const tooltipProps = {
  contentStyle: {
    backgroundColor: "var(--card)",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius-md)",
    color: "var(--card-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--muted-foreground)" },
} as const;

function seriesColor(series: ChartSeries, index: number): string {
  return series.color ?? palette[index % palette.length] ?? "var(--primary)";
}

function ChartFrame({ children, height = 260 }: { children: ReactElement; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

export function LineChart({ data, series, xKey, height, className }: ChartProps) {
  return (
    <div className={className}>
      <ChartFrame height={height}>
        <RechartsLineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} />
          <YAxis {...axisProps} />
          <Tooltip {...tooltipProps} />
          {series.map((item, index) => (
            <Line
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.label}
              stroke={seriesColor(item, index)}
              strokeWidth={2}
              dot={false}
            />
          ))}
        </RechartsLineChart>
      </ChartFrame>
    </div>
  );
}

export function BarChart({ data, series, xKey, height, className }: ChartProps) {
  return (
    <div className={className}>
      <ChartFrame height={height}>
        <RechartsBarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} />
          <YAxis {...axisProps} />
          <Tooltip {...tooltipProps} />
          {series.map((item, index) => (
            <Bar
              key={item.key}
              dataKey={item.key}
              name={item.label}
              fill={seriesColor(item, index)}
              radius={[4, 4, 0, 0]}
            />
          ))}
        </RechartsBarChart>
      </ChartFrame>
    </div>
  );
}
