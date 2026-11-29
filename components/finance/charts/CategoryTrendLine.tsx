"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ChartTooltip } from "@/components/finance/charts/ChartTooltip";

export type CategoryTrendPoint = { month: string } & Record<string, number | string>;
export type CategoryTrendSeries = { key: string; name: string; color: string };

function shortMonthLabel(monthISO: string): string {
  const [year, month] = monthISO.split("-").map(Number);
  const label = new Intl.DateTimeFormat("sk-SK", { month: "short" }).format(new Date(year, month - 1, 1));
  return label.replace(/\.$/, "");
}

/** Each line uses the category's own stored color — consistent with CategoryDonut, not a generic chart palette. */
export function CategoryTrendLine({ data, series }: { data: CategoryTrendPoint[]; series: CategoryTrendSeries[] }) {
  const chartData = data.map((point) => ({ ...point, label: shortMonthLabel(point.month) }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-subtle-bg)" vertical={false} />
        <XAxis dataKey="label" stroke="var(--text-muted)" tickLine={false} axisLine={false} fontSize={12} />
        <YAxis hide />
        <Tooltip content={<ChartTooltip />} />
        {series.map((entry) => (
          <Line
            key={entry.key}
            type="monotone"
            dataKey={entry.key}
            name={entry.name}
            stroke={entry.color}
            strokeWidth={2}
            dot={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
