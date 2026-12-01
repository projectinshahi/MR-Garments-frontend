"use client";

import type { OrderReportsResponse } from "@/lib/api/reports-types";

import { ReportDownload } from "../report-actions";
import { orderReportsFile } from "./order-reports-file";

/**
 * The page's "Download report": built when a format is chosen from the RPT-O2 response the page already holds (its rows
 * are the table's, so they reach the browser once), not built on the server and sent with every view.
 */
export function OrderReportsDownload({ data, today }: { data: OrderReportsResponse; today: string }) {
  return <ReportDownload file={() => orderReportsFile(data, today)} />;
}
