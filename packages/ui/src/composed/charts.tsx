"use client";

import {
  Area,
  AreaChart as RechartsAreaChart,
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart as RechartsLineChart,
  Pie,
  PieChart as RechartsPieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReactElement } from "react";

import { cn } from "../lib/utils";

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
  /** Muestra la leyenda de series. Por defecto true. */
  showLegend?: boolean;
  /** Mensaje cuando no hay datos. */
  emptyMessage?: string;
  className?: string;
};

export type PieChartProps = {
  /** Cada punto tiene una etiqueta (`name`) y un valor (`value`). */
  data: { name: string; value: number; color?: string }[];
  height?: number;
  showLegend?: boolean;
  emptyMessage?: string;
  className?: string;
};

export type DonutChartProps = PieChartProps;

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

const legendProps = {
  wrapperStyle: { fontSize: 12, color: "var(--muted-foreground)" },
} as const;

function ChartFrame({ children, height = 260 }: { children: ReactElement; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

function ChartEmpty({ height = 260, message, className }: { height?: number; message: string; className?: string }) {
  return (
    <div
      role="status"
      style={{ height }}
      className={cn(
        "flex w-full items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground",
        className,
      )}
    >
      {message}
    </div>
  );
}

export function LineChart({
  data,
  series,
  xKey,
  height,
  showLegend = true,
  emptyMessage = "Sin datos para mostrar",
  className,
}: ChartProps) {
  if (data.length === 0) return <ChartEmpty height={height} message={emptyMessage} className={className} />;
  return (
    <div className={className}>
      <ChartFrame height={height}>
        <RechartsLineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} />
          <YAxis {...axisProps} />
          <Tooltip {...tooltipProps} />
          {showLegend ? <Legend {...legendProps} /> : null}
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

export function AreaChart({
  data,
  series,
  xKey,
  height,
  showLegend = true,
  emptyMessage = "Sin datos para mostrar",
  className,
}: ChartProps) {
  if (data.length === 0) return <ChartEmpty height={height} message={emptyMessage} className={className} />;
  return (
    <div className={className}>
      <ChartFrame height={height}>
        <RechartsAreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} />
          <YAxis {...axisProps} />
          <Tooltip {...tooltipProps} />
          {showLegend ? <Legend {...legendProps} /> : null}
          {series.map((item, index) => (
            <Area
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.label}
              stroke={seriesColor(item, index)}
              fill={seriesColor(item, index)}
              fillOpacity={0.15}
              strokeWidth={2}
            />
          ))}
        </RechartsAreaChart>
      </ChartFrame>
    </div>
  );
}

export function BarChart({
  data,
  series,
  xKey,
  height,
  showLegend = true,
  emptyMessage = "Sin datos para mostrar",
  className,
}: ChartProps) {
  if (data.length === 0) return <ChartEmpty height={height} message={emptyMessage} className={className} />;
  return (
    <div className={className}>
      <ChartFrame height={height}>
        <RechartsBarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} />
          <YAxis {...axisProps} />
          <Tooltip {...tooltipProps} />
          {showLegend ? <Legend {...legendProps} /> : null}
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

function PieBase({
  data,
  height,
  showLegend = true,
  emptyMessage = "Sin datos para mostrar",
  className,
  innerRadius,
}: PieChartProps & { innerRadius: number | string }) {
  if (data.length === 0) return <ChartEmpty height={height} message={emptyMessage} className={className} />;
  return (
    <div className={className}>
      <ChartFrame height={height}>
        <RechartsPieChart>
          <Tooltip {...tooltipProps} />
          {showLegend ? <Legend {...legendProps} /> : null}
          <Pie
            data={data.map((item, index) => ({
              ...item,
              fill: item.color ?? palette[index % palette.length] ?? "var(--primary)",
            }))}
            dataKey="value"
            nameKey="name"
            innerRadius={innerRadius}
            outerRadius="80%"
            stroke="var(--card)"
          />
        </RechartsPieChart>
      </ChartFrame>
    </div>
  );
}

export function PieChart(props: PieChartProps) {
  return <PieBase {...props} innerRadius={0} />;
}

export function DonutChart(props: DonutChartProps) {
  return <PieBase {...props} innerRadius="55%" />;
}
