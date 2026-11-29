"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { ChartTooltip } from "@/components/finance/charts/ChartTooltip";
import type { CategoryBreakdownEntry } from "@/lib/finance/calc/category-breakdown";

/** The donut's ring alone (Recharts) — loaded lazily inside CategoryDonut's fixed 224 px box. */
export function CategoryDonutRing({ data }: { data: CategoryBreakdownEntry[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          dataKey="amountCents"
          nameKey="name"
          innerRadius="65%"
          outerRadius="100%"
          paddingAngle={2}
          stroke="none"
        >
          {data.map((entry) => (
            <Cell key={entry.categoryId ?? "none"} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip content={<ChartTooltip />} />
      </PieChart>
    </ResponsiveContainer>
  );
}
