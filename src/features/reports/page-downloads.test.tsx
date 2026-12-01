import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LandedCostData } from "@/features/landed-cost/data/queries";
import { LandedCostDownload } from "@/features/landed-cost/landed-cost-download";
import { landedCostFile } from "@/features/landed-cost/landed-cost-files";
import { OrderReportDownload } from "@/features/order-detail/shared/order-report-download";
import { supplierInsightsFile } from "@/features/suppliers/insight-files";
import { InsightsDownload } from "@/features/suppliers/insights-download";
import { apiClient } from "@/lib/api/client";
import type { SuppliersInsights } from "@/lib/api/suppliers-types";

import { csvRows, downloadReport, type ReportFile } from "./report-files";
import { toCsv } from "./csv";
import { orderReportFile } from "./order-report/order-report-file";
import { report } from "./order-report/test-fixtures";
import { OrderReportsDownload } from "./order-reports/order-reports-download";
import { orderReportsFile } from "./order-reports/order-reports-file";
import { toPdf } from "./pdf";
import { SupplierOrdersDownload } from "./supplier-orders/supplier-orders-download";
import { supplierOrdersFile } from "./supplier-orders/supplier-orders-file";
import { data as supplierOrders } from "./supplier-orders/test-fixtures";
import { toXlsx } from "./xlsx";

// Performance pass 2 (#9): five pages build their "Download report" file in the browser when a format is chosen, no
// longer on the server into every view. Each test builds the file the old way (the builder on the server's data) and
// the new way (the page's download component, from the data the page hands it, copied as the page payload would copy
// it, or from the API call it makes on click), and checks the two files are the same in every format, byte for byte.

const TODAY = "2026-11-24";
vi.mock("@/lib/today", () => ({ todayInIndia: () => TODAY }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/api/client", () => ({ apiClient: { get: vi.fn() } }));
vi.mock("./report-files", async (actual) => ({ ...(await actual<typeof import("./report-files")>()), downloadReport: vi.fn() }));
const get = vi.mocked(apiClient.get);

beforeEach(() => vi.clearAllMocks());

/** The file the page's download menu saves as CSV (each format gets the same file). */
async function downloaded(ui: React.ReactNode) {
  const user = userEvent.setup();
  render(ui);
  await user.click(screen.getByRole("button", { name: "Download report" }));
  await user.click(screen.getByRole("menuitem", { name: "Download CSV (.csv)" }));
  await waitFor(() => expect(downloadReport).toHaveBeenCalledOnce());
  return vi.mocked(downloadReport).mock.calls[0]![0];
}

const GENERATED = "Generated 24 Nov 2026, 10:00";
function expectSameFile(now: ReportFile, before: ReportFile) {
  expect(now).toEqual(before);
  expect(toCsv(csvRows(now))).toBe(toCsv(csvRows(before)));
  expect(toXlsx(now, GENERATED)).toEqual(toXlsx(before, GENERATED));
  expect(toPdf(now, GENERATED)).toEqual(toPdf(before, GENERATED));
}

describe("page downloads built in the browser: the same files as when the server built them", () => {
  it("Landed Cost, from the orders, KPIs and teams the page already holds", async () => {
    const data: LandedCostData = {
      kpis: { finishedTotalInr: 18000, finishedPieces: 100, finishedPos: ["PO-1"], estimatePos: ["PO-2"], estimateWaitingFor: "transport" },
      orders: [
        {
          orderId: "o1",
          po: "PO-1",
          supplier: { id: "s1", name: "Foshan Fabrics" },
          currency: "CNY",
          item: "Denim jeans",
          quantity: 100,
          unit: "pcs",
          orderDate: "2026-10-01",
          orderValueCny: 1000,
          poValueCny: 1000,
          exchangeRate: 12.5,
          terms: "FOB",
          goodsInr: 12100,
          seaFreightInr: 2400,
          clearingInr: 3000,
          transportInr: 500,
          totalInr: 18000,
          stockedPieces: 100,
          perPieceInr: 180,
          final: true,
          waitingFor: null,
          teams: [{ teamId: "retail", team: "Retail team", pieces: 100, costInr: 18000 }],
          goodsPayments: [
            { entryId: "e1", entryType: "payment", paymentId: "g1", advanceEntryId: null, entryDate: "2026-10-02", amount: 400, exchangeRate: 12, amountInr: 4800, mode: "Wire", reference: "UTR 1", memoPo: "PO-1" },
            { entryId: "e2", entryType: "adjustment", paymentId: null, advanceEntryId: null, entryDate: "2026-10-20", amount: 600, exchangeRate: null, amountInr: null, mode: null, reference: null, memoPo: null },
          ],
        },
        {
          orderId: "o2",
          po: "PO-2",
          supplier: { id: "s2", name: "Yiwu Trims Ltd." },
          currency: "USD",
          item: "Track pants",
          quantity: 50,
          unit: "pcs",
          orderValueCny: 300,
          terms: "CNF",
          goodsInr: 0,
          seaFreightInr: 0,
          clearingInr: null,
          transportInr: null,
          totalInr: 0,
          stockedPieces: 0,
          perPieceInr: null,
          final: false,
          waitingFor: "transport",
          teams: [],
          goodsPayments: [],
        },
      ],
      suppliers: [
        { id: "s1", name: "Foshan Fabrics" },
        { id: "s2", name: "Yiwu Trims Ltd." },
      ],
      teams: [{ id: "retail", name: "Retail team" }],
      teamId: null,
      supplierId: null,
    } as LandedCostData;
    const filters = "Team: Retail team";
    const sent = structuredClone(data);
    const now = await downloaded(<LandedCostDownload orders={sent.orders} kpis={sent.kpis} teams={sent.teams} teamId={sent.teamId} filters={filters} />);
    expectSameFile(now, landedCostFile(data, filters, TODAY));
  });

  it("Order reports, from the RPT-O2 response the page already holds", async () => {
    const data = {
      rows: supplierOrders.suppliers.flatMap((group) => group.rows),
      summary: supplierOrders.summary,
      filter: supplierOrders.filter,
      options: { suppliers: [{ id: "s1", name: "Ningbo Knits" }], warehouses: [] },
    };
    const now = await downloaded(<OrderReportsDownload data={structuredClone(data)} today={TODAY} />);
    expectSameFile(now, orderReportsFile(data, TODAY));
  });

  it("Supplier order details, from the RPT-S1 response the page already holds", async () => {
    const now = await downloaded(<SupplierOrdersDownload data={structuredClone(supplierOrders)} today={TODAY} />);
    expectSameFile(now, supplierOrdersFile(supplierOrders, TODAY));
  });

  it("Reports › Order Report, from RPT-O1 loaded on click: the call the page made, for the page's PO", async () => {
    get.mockResolvedValue(structuredClone(report));
    const now = await downloaded(<OrderReportDownload po={report.order.po} size="sm" />);
    // The page's own call (getOrderReport): the PO encoded once, so "MR/2026/001" stays one path segment.
    expect(get).toHaveBeenCalledWith("/orders/MR%2F2026%2F001/report");
    expectSameFile(now, orderReportFile(report, TODAY));
  });

  it.each(["performance", "analytics"] as const)("Supplier %s, from SUP-2 loaded on click with the page's period and supplier", async (tab) => {
    const row = {
      supplierId: "s1",
      code: "SUP-001",
      name: "Foshan Fabrics",
      country: "China",
      orders: 4,
      completed: 2,
      completionRate: 50,
      delivered: 3,
      onTime: 2,
      onTimeRate: 67,
      delayed: 1,
      averageDeliveryDays: 21,
      value: [
        { currency: "CNY" as const, amount: 12000 },
        { currency: "USD" as const, amount: 300 },
      ],
      balance: [{ currency: "CNY" as const, amount: -2000 }],
      heldCurrencies: [],
    };
    const insights: SuppliersInsights = {
      filter: { from: "2026-10-01", to: "2026-10-31", supplier: "Foshan Fabrics" },
      suppliers: { total: 3, active: 2 },
      summary: { orders: 4, completed: 2, completionRate: 50, delivered: 3, onTime: 2, onTimeRate: 67, delayed: 1, averageDeliveryDays: 21 },
      bySupplier: [row],
      top: [row],
      byCountry: [
        { country: "China", suppliers: 2 },
        { country: "", suppliers: 1 },
      ],
      monthly: [{ month: "2026-10", value: [{ currency: "CNY", amount: 12000 }], paid: [{ currency: "USD", amount: 100 }], paidInr: 8800 }],
    };
    get.mockResolvedValue(structuredClone(insights));
    const id = "5f0c7a52-8a0e-4c1e-9d3b-2b9c1f7e4a10";
    const now = await downloaded(<InsightsDownload query={`?period=2026-10&supplier=${id}`} tab={tab} />);
    // The page's own call (getSupplierInsights): the period as a month's from/to, the supplier id.
    expect(get).toHaveBeenCalledWith(`/suppliers/insights?from=2026-10-01&to=2026-10-31&supplierId=${id}`);
    expectSameFile(now, supplierInsightsFile({ data: insights, today: TODAY }, tab));
  });
});
