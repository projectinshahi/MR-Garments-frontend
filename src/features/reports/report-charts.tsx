"use client";

import { BarChart } from "@/components/shared/bar-chart";
import { formatINR } from "@/lib/formatters";

import { monthLabel } from "./report-logic";
import type { MonthCost } from "./report-widgets";

// The reports' INR chart. Client-side because the value formatter is a function; a module of its own so the report
// tables (report-widgets.tsx) don't bring recharts to pages that draw no chart.

/** "Landed cost by month" bars (38), with ₹ value labels. */
export function LandedCostChart({ months, className }: { months: MonthCost[]; className?: string }) {
  return (
    <BarChart
      label="Landed cost by month"
      data={months.map((m) => ({ label: monthLabel(m.month), value: m.landedCostInr }))}
      formatValue={(value) => formatINR(value)}
      className={className}
    />
  );
}
