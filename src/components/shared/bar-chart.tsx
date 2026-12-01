"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { SIZES } from "./bar-chart-impl";

export type BarDatum = { label: string; value: number };

// recharts (about 93 KB gzip) loads after the page, on the client only: its ResponsiveContainer draws nothing on the
// server anyway. Until then a placeholder fills the chart's box (every caller gives it a fixed height), so nothing moves.
const Bars = dynamic(() => import("./bar-chart-impl").then((m) => m.Bars), { ssr: false, loading: () => <Skeleton className="size-full" /> });

/**
 * Vertical bars with the value printed above each bar and muted category labels (deliveries per day,
 * landed cost by month). Zero values render as a thin track bar, as in the references. Every category label
 * is drawn (interval 0); `size="sm"` sets the smaller side-card type so seven day labels fit a 290 px chart.
 */
export function BarChart({
  data,
  label,
  formatValue = String,
  size = "default",
  className,
}: {
  data: BarDatum[];
  /** Accessible description of the chart. */
  label: string;
  formatValue?: (value: number) => string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <figure aria-label={label} className={cn("w-full", className)}>
      <Bars data={data} formatValue={formatValue} size={size} />
    </figure>
  );
}
