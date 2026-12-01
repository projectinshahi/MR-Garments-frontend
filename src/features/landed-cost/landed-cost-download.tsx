"use client";

import { ReportDownload } from "@/features/reports/report-actions";
import { todayInIndia } from "@/lib/today";

import type { LandedCostData } from "./data/queries";
import { landedCostFile } from "./landed-cost-files";

/**
 * The page's "Download report": the file is built when a format is chosen, from the orders the page already holds (the
 * same rows the table shows, so they reach the browser once), not built on the server and sent with every view.
 */
export function LandedCostDownload({ orders, kpis, teams, teamId, filters }: Pick<LandedCostData, "orders" | "kpis" | "teams" | "teamId"> & { filters: string }) {
  return <ReportDownload file={() => landedCostFile({ orders, kpis, teams, teamId }, filters, todayInIndia())} />;
}
