"use client";

import { ReportDownload } from "@/features/reports/report-actions";
import type { FileFormat, ReportFile } from "@/features/reports/report-files";
import { apiClient } from "@/lib/api/client";
import type { HistoryEventsResponse, HistoryOrdersResponse, HistoryPaymentsResponse, SupplierHistoryReport } from "@/lib/api/supplier-history-types";
import { notifySuccess } from "@/lib/feedback";

import { historyFile, historyOrdersFile, historyPaymentsFile } from "./history-file";

/** Every row matching a history list's filters: all=1 makes the API skip its paging. */
const loadAll = <T,>(apiPath: string) => apiClient.get<T>(`${apiPath}${apiPath.includes("?") ? "&" : "?"}all=1`);
const saved = (file: ReportFile, format: FileFormat) => notifySuccess(`Saved ${file.filename}.${format}`);
/** The filters `apiPath` carries, for the file's filters line. */
const queryOf = (apiPath: string) => new URLSearchParams(apiPath.split("?")[1]);

/**
 * "Download report" for a history timeline: the click shows "Preparing…" at once, loads every matching event (all=1,
 * the page's filters) and builds the file in the browser; a toast says when it is saved, a failure is toasted.
 */
export function HistoryDownload({ apiPath, title, filename, filters, withSupplier }: { apiPath: string; title: string; filename: string; filters: string; withSupplier: boolean }) {
  return (
    <ReportDownload
      file={async () => historyFile((await loadAll<HistoryEventsResponse | SupplierHistoryReport>(apiPath)).events.rows, { title, filename, filters, withSupplier })}
      onSaved={saved}
    />
  );
}

/** The Orders tab's "Download report", built the same way from every order matching the tab's filters. */
export function HistoryOrdersDownload({ apiPath, today }: { apiPath: string; today: string }) {
  return <ReportDownload file={async () => historyOrdersFile(await loadAll<HistoryOrdersResponse>(apiPath), queryOf(apiPath), today)} onSaved={saved} />;
}

/** The Payments tab's "Download report", built the same way from every payment matching the tab's filters. */
export function HistoryPaymentsDownload({ apiPath, today }: { apiPath: string; today: string }) {
  return <ReportDownload file={async () => historyPaymentsFile(await loadAll<HistoryPaymentsResponse>(apiPath), queryOf(apiPath), today)} onSaved={saved} />;
}
