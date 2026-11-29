"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ChartTooltip } from "@/components/finance/charts/ChartTooltip";

export type IncomeExpensePoint = { month: string; incomeCents: number; expenseCents: number };

function shortMonthLabel(monthISO: string): string {
  const [year, month] = monthISO.split("-").map(Number);
  const label = new Intl.DateTimeFormat("sk-SK", { month: "short" }).format(new Date(year, month - 1, 1));
  return label.replace(/\.$/, "");
}

/** Income/expense use the semantic positive/negative colors directly — this is exactly the case those tokens exist for. */
export function IncomeExpenseBar({ data }: { data: IncomeExpensePoint[] }) {
  const chartData = data.map((point) => ({
    label: shortMonthLabel(point.month),
    Príjem: point.incomeCents,
    Výdavok: point.expenseCents,
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-subtle-bg)" vertical={false} />
        <XAxis dataKey="label" stroke="var(--text-muted)" tickLine={false} axisLine={false} fontSize={12} />
        <YAxis hide />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--glass-subtle-bg)" }} />
        <Bar dataKey="Príjem" fill="var(--positive)" radius={[4, 4, 0, 0]} />
        <Bar dataKey="Výdavok" fill="var(--negative)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
