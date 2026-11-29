"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ChartTooltip } from "@/components/finance/charts/ChartTooltip";
import { formatIsoDate } from "@/lib/format";

export type BalancePoint = { date: string; balanceCents: number };

export function BalanceAreaChart({ data }: { data: BalancePoint[] }) {
  const gradientId = useId();
  const chartData = data.map((point) => ({ label: formatIsoDate(point.date), Zostatok: point.balanceCents }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={chartData}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-subtle-bg)" vertical={false} />
        <XAxis dataKey="label" stroke="var(--text-muted)" tickLine={false} axisLine={false} fontSize={12} />
        <YAxis hide />
        <Tooltip content={<ChartTooltip />} />
        <Area type="monotone" dataKey="Zostatok" stroke="var(--accent)" fill={`url(#${gradientId})`} strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
