"use client";

import { Bar, BarChart as RechartsBarChart, Cell, LabelList, XAxis } from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { cn } from "@/lib/utils";

import type { BarDatum } from "./bar-chart";

// The recharts half of BarChart (bar-chart.tsx), loaded on demand so recharts stays out of the pages' first load.

const config = { value: { label: "Value", color: "var(--chart-1)" } } satisfies ChartConfig;

export const SIZES = {
  default: { tick: 14, tickMargin: 10, top: 28, gap: "18%", value: "text-sm", offset: 8, axisHeight: null },
  // Side-card chart, Deliveries per day on the Delivery Calendar (18): 11 px days 5.5 px under the axis (Recharts
  // adds its 6 px tick size even without tick lines), 12 px values, bars 84 % of the band (gap applies per side).
  sm: { tick: 11, tickMargin: 0, top: 18, gap: "8%", value: "text-xs", offset: 7, axisHeight: 18 },
} as const;

/** The bars, axis and value labels, filling BarChart's figure. */
export function Bars({ data, formatValue, size }: { data: BarDatum[]; formatValue: (value: number) => string; size: keyof typeof SIZES }) {
  const s = SIZES[size];
  return (
    <ChartContainer config={config} className="aspect-auto h-full w-full">
      <RechartsBarChart data={data} margin={{ top: s.top, right: 0, bottom: 0, left: 0 }} barCategoryGap={s.gap}>
        <XAxis
          dataKey="label"
          interval={0}
          {...(s.axisHeight ? { height: s.axisHeight } : {})}
          tickLine={false}
          axisLine={{ stroke: "var(--border)" }}
          tickMargin={s.tickMargin}
          tick={{ fill: "var(--muted-foreground)", fontSize: s.tick }}
        />
        <Bar dataKey="value" radius={[5, 5, 0, 0]} minPointSize={3} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.label} fill={d.value === 0 ? "var(--chart-track)" : "var(--chart-1)"} />
          ))}
          <LabelList dataKey="value" position="top" offset={s.offset} formatter={(v: unknown) => formatValue(Number(v))} className={cn("fill-foreground font-bold", s.value)} />
        </Bar>
      </RechartsBarChart>
    </ChartContainer>
  );
}
