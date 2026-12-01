"use client";

import type { SupplierStatement } from "@/lib/api/deposits-types";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/formatters";
import { todayInIndia } from "@/lib/today";

import type { SupplierPaymentDetail } from "./data/queries";
import { detailQuery, PAGE_PARAMS } from "./data/supplier-detail-params";
import { ReportDownload } from "./report-actions";
import { describeFilters } from "./report-files";
import { supplierDetailFile } from "./supplier-detail-files";
import { useDetailUrl } from "./supplier-detail-tables";

/**
 * The supplier detail's "Download report": the page shows ten rows a list, so the file loads every row of each list
 * (RPT-5D `all=1`) with the page's filters as the URL has them now (inside the SupplierDetailUrlProvider), and the supplier's
 * deposits (SD-1) when the user may view payments. `period`: the report period's label, or null.
 */
export function SupplierDetailDownload({ supplierId, supplierName, period }: { supplierId: string; supplierName: string; period: string | null }) {
  const { query: params } = useDetailUrl();
  const filters = describeFilters([
    `Supplier: ${supplierName}`,
    period && `Period: ${period}`,
    (params.get("paymentFrom") || params.get("paymentTo")) &&
      `Payment dates: ${params.get("paymentFrom") ? formatDate(params.get("paymentFrom")!) : "start"} to ${params.get("paymentTo") ? formatDate(params.get("paymentTo")!) : "today"}`,
    /^[1-6]$/.test(params.get("stage") ?? "") && `Orders at stage ${params.get("stage")}`,
  ]);
  const file = async () => {
    const query = new URLSearchParams(detailQuery(params).slice(1));
    for (const key of Object.values(PAGE_PARAMS)) query.delete(key);
    query.set("all", "1");
    const id = encodeURIComponent(supplierId);
    const [data, statement] = await Promise.all([
      apiClient.get<SupplierPaymentDetail>(`/reports/payments-per-supplier/${id}?${query}`),
      apiClient.get<SupplierStatement>(`/suppliers/${id}/deposits`).catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 403) return null;
        throw error;
      }),
    ]);
    return supplierDetailFile(data, statement, filters, todayInIndia());
  };
  return <ReportDownload file={file} />;
}
