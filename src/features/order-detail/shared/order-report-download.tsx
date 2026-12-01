"use client";

import { orderReportFile } from "@/features/reports/order-report/order-report-file";
import { ReportDownload } from "@/features/reports/report-actions";
import { apiClient } from "@/lib/api/client";
import type { OrderReport } from "@/lib/api/reports-types";
import { todayInIndia } from "@/lib/today";

/**
 * Every order tab's "Download report": the order's full report (RPT-O1 and its eleven sheets, the Report tab's file),
 * loaded when a format is chosen, so a tab never loads more than it shows. Reports › Order Report uses it too (`size`
 * "sm"), so its page doesn't carry the file.
 */
export function OrderReportDownload({ po, size }: { po: string; size?: React.ComponentProps<typeof ReportDownload>["size"] }) {
  return (
    <ReportDownload
      size={size}
      file={async () => orderReportFile(await apiClient.get<OrderReport>(`/orders/${encodeURIComponent(po)}/report`), todayInIndia())}
    />
  );
}
