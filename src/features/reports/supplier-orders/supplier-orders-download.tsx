"use client";

import type { SupplierOrdersResponse } from "@/lib/api/reports-types";

import { ReportDownload } from "../report-actions";
import { supplierOrdersFile } from "./supplier-orders-file";

/**
 * The page's "Download report": built when a format is chosen from the RPT-S1 response the page already holds (each
 * supplier's rows are its table's, so they reach the browser once), not built on the server and sent with every view.
 */
export function SupplierOrdersDownload({ data, today }: { data: SupplierOrdersResponse; today: string }) {
  return <ReportDownload file={() => supplierOrdersFile(data, today)} />;
}
