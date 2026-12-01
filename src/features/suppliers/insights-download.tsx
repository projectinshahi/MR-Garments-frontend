"use client";

import { reportQuery } from "@/features/reports/data/filters";
import { ReportDownload } from "@/features/reports/report-actions";
import { apiClient } from "@/lib/api/client";
import type { SuppliersInsights } from "@/lib/api/suppliers-types";
import { todayInIndia } from "@/lib/today";

import { supplierInsightsFile } from "./insight-files";

/**
 * Performance and Analytics "Download report": the tab's file from SUP-2 for the page's ?period= and ?supplier=
 * (`query`, the page's filterQuery), loaded when a format is chosen (the call the page made), so the page doesn't carry
 * the file. The charts and tables hold only parts of SUP-2.
 */
export function InsightsDownload({ query, tab }: { query: string; tab: "performance" | "analytics" }) {
  return (
    <ReportDownload
      file={async () => supplierInsightsFile({ data: await apiClient.get<SuppliersInsights>(`/suppliers/insights${reportQuery(new URLSearchParams(query))}`), today: todayInIndia() }, tab)}
    />
  );
}
