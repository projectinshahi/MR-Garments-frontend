import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { csvRows, downloadReport } from "@/features/reports/report-files";
import { cny, row } from "@/features/reports/supplier-orders/test-fixtures";
import { apiClient } from "@/lib/api/client";
import type { HistoryOrdersResponse, HistoryPayment, HistoryPaymentsResponse } from "@/lib/api/supplier-history-types";

import { MIGRATED, NOT_RECORDED } from "./history-logic";
import { HistoryOrdersScreen, HistoryPaymentsScreen } from "./history-screens";

// The supplier profile's Orders and Payments tabs each download their own file: the click loads every row matching the
// tab's filters for this supplier (all=1, the page dropped) and writes exactly the rows the API returned.

const TODAY = "2026-11-24";
vi.mock("next/navigation", () => ({ usePathname: () => "/suppliers/s1/orders", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/api/client", () => ({ apiClient: { get: vi.fn() } }));
vi.mock("@/features/reports/report-files", async (actual) => ({ ...(await actual<typeof import("@/features/reports/report-files")>()), downloadReport: vi.fn() }));
const get = vi.mocked(apiClient.get);

beforeEach(() => vi.clearAllMocks());

const supplier = { id: "s1", name: "Ningbo Knits & Co.", code: "SUP-001", status: "active" };
/** The tab's URL: filters, plus page 2 of the table, which the download must not keep. */
const SEARCH = "q=PO-20&from=2026-11-30&to=2026-10-01&status=active&page=2";

/** Chooses CSV from the tab's download menu; returns the file handed to the browser. */
async function download(ui: React.ReactNode) {
  const user = userEvent.setup();
  render(ui);
  await user.click(screen.getByRole("button", { name: "Download report" }));
  await user.click(screen.getByRole("menuitem", { name: "Download CSV (.csv)" }));
  await waitFor(() => expect(downloadReport).toHaveBeenCalledOnce());
  return vi.mocked(downloadReport).mock.calls[0]![0];
}

describe("Orders tab download", () => {
  // The tab holds one page (one row); the API's all=1 answer holds all three matching orders.
  const orders = [row({}), cny, row({ id: "o3", po: "PO-2052" })];
  const all: HistoryOrdersResponse = {
    supplier,
    orders: { rows: orders.map((order) => ({ ...order, protectedAt: null })), page: 1, pageSize: 3, total: 3 },
    byCurrency: [
      { currency: "CNY", orderValueCny: 500, poValueCny: 500, settledCny: 500, outstandingCny: 0 },
      { currency: "USD", orderValueCny: 2880, poValueCny: 2800, settledCny: 1600, outstandingCny: 1280 },
    ],
    dollarCost: { usd: null, missing: 1 },
  };
  const page = { data: { ...all, orders: { rows: all.orders.rows.slice(0, 1), page: 2, pageSize: 1, total: 3 } }, search: SEARCH, today: TODAY };

  it("loads every order of this supplier matching the tab's filters and writes each one, under the tab's KPIs", async () => {
    get.mockResolvedValue(all);
    const file = await download(<HistoryOrdersScreen id="s1" page={page} linkPos={false} />);

    // Dates swapped back, search and status kept, the page dropped: all=1 returns every matching row.
    expect(get).toHaveBeenCalledExactlyOnceWith("/suppliers/s1/history/orders?from=2026-10-01&to=2026-11-30&q=PO-20&status=active&all=1");
    expect(file).toMatchObject({ title: "Supplier orders: Ningbo Knits & Co.", filename: "supplier-orders-ningbo-knits-co-2026-11-24", filters: "PO: PO-20 · Ningbo Knits & Co. · 1 Oct 2026 to 30 Nov 2026 · Active" });
    expect(file.sections.map((section) => section.title)).toEqual(["Summary", "Ningbo Knits & Co.: orders in CNY", "Ningbo Knits & Co.: orders in USD", "Order lines in CNY", "Order lines in USD"]);
    // The API's figures as the tab's KPIs show them, nothing this tab does not load (no INR placeholders).
    expect(file.sections[0]!.rows).toEqual([
      ["Orders", 3],
      ["PO value (CNY)", 500],
      ["Order value (received) (CNY)", 500],
      ["Paid (settled) (CNY)", 500],
      ["Outstanding (CNY)", 0],
      ["PO value (USD)", 2800],
      ["Order value (received) (USD)", 2880],
      ["Paid (settled) (USD)", 1600],
      ["Outstanding (USD)", 1280],
      ["Dollar cost (USD)", "No USD rate saved for 1 order"],
    ]);
    // Exactly the orders returned, each once, all of them this supplier's.
    const tables = file.sections.slice(1, 3);
    expect(tables.flatMap((table) => table.rows.map((cells) => cells[0])).sort()).toEqual(["PO-2050", "PO-2051", "PO-2052"]);
    expect(tables.every((table) => table.rows.every((cells) => cells[2] === "Ningbo Knits & Co."))).toBe(true);
    expect(toCsvText(file)).not.toContain("SUP-001");
  });
});

describe("Payments tab download", () => {
  const payment = (over: Partial<HistoryPayment>): HistoryPayment => ({
    id: "p1",
    orderId: null,
    po: null,
    supplierId: "s1",
    supplier: "Ningbo Knits & Co.",
    currency: "CNY",
    kind: "Payment",
    payee: "Ningbo Knits & Co.",
    payeeRole: "supplier",
    amountCny: 1000,
    status: "paid",
    paidOn: "2026-11-10",
    dueDate: null,
    rateInr: 12,
    amountInr: 12000,
    mode: "Bank transfer",
    reference: "UTR-1",
    notes: "",
    recordedAt: "2026-11-10T05:00:00.000Z",
    voided: false,
    voidedAt: null,
    voidedBy: "", // as the API sends it when nobody is recorded
    voidReason: "",
    held: false,
    source: "payment",
    recordedBy: "Asha",
    migrated: false,
    ledgerCredit: 1000,
    ledgerVoid: null,
    settlesNow: [{ po: "PO-2051", amount: 500 }],
    ...over,
  });
  const payments = [
    payment({}),
    payment({ id: "p2", reference: "UTR-2", voided: true, voidedAt: "2026-11-12T06:00:00.000Z", voidReason: "Entered twice", ledgerVoid: -1000, settlesNow: [] }),
    payment({ id: "p3", currency: "USD", amountCny: 50, rateInr: 88, amountInr: 4400, reference: "", source: "advance", kind: "Payment", recordedBy: null, migrated: true, ledgerCredit: 50, settlesNow: [] }),
  ];
  const all: HistoryPaymentsResponse = {
    supplier,
    payments: { rows: payments, page: 1, pageSize: 3, total: 3 },
    totals: [
      { currency: "CNY", active: 1000, count: 1, voided: 1 },
      { currency: "USD", active: 50, count: 1, voided: 0 },
    ],
  };
  const page = { data: { ...all, payments: { rows: payments.slice(0, 1), page: 2, pageSize: 1, total: 3 } }, search: SEARCH, today: TODAY };

  it("loads every payment of this supplier matching the tab's filters and writes each one as the tab shows it", async () => {
    get.mockResolvedValue(all);
    const file = await download(<HistoryPaymentsScreen id="s1" page={page} linkPos={false} />);

    expect(get).toHaveBeenCalledExactlyOnceWith("/suppliers/s1/history/payments?from=2026-10-01&to=2026-11-30&q=PO-20&status=active&all=1");
    expect(file).toMatchObject({ title: "Supplier payments: Ningbo Knits & Co.", filename: "supplier-payments-ningbo-knits-co-2026-11-24", filters: "Ningbo Knits & Co. · 1 Oct 2026 to 30 Nov 2026 · Active · “PO-20”" });
    expect(file.sections[0]!.rows).toEqual([
      ["Payments recorded (less their voids)", "CNY 1,000.00 · USD 50.00"],
      ["Active payments", 2],
      ["Voided", 1],
    ]);
    const [cnyTable, usdTable] = file.sections.slice(1);
    expect(file.sections).toHaveLength(3);
    expect([cnyTable!.title, usdTable!.title]).toEqual(["Payments in CNY", "Payments in USD"]);
    const cells = (table: typeof cnyTable, index: number) => Object.fromEntries(table!.columns.map((column, at) => [column.header, table!.rows[index]![at]]));
    expect(cnyTable!.rows).toHaveLength(2);
    expect(cells(cnyTable, 0)).toMatchObject({ Reference: "UTR-1", "Amount (CNY)": 1000, Status: "Active", "Ledger credit (CNY)": 1000, "Settles now (derived, CNY)": "PO-2051 500.00", "Recorded by": "Asha" });
    expect(cells(cnyTable, 1)).toMatchObject({ Reference: "UTR-2", Status: "Voided", "Void reason": "Entered twice", "Voided by": NOT_RECORDED, "Ledger void (CNY)": -1000, "Settles now (derived, CNY)": null });
    expect(usdTable!.rows).toHaveLength(1);
    expect(cells(usdTable, 0)).toMatchObject({ Payment: "Legacy advance receipt", Status: "Active (archive)", "Amount (USD)": 50, "INR equivalent (INR)": 4400, "Settles now (derived, USD)": "Available credit", "Recorded at": MIGRATED, "Recorded by": null });
    expect(toCsvText(file)).not.toContain("SUP-001");
  });
});

const toCsvText = (file: Parameters<typeof csvRows>[0]) => JSON.stringify(csvRows(file));
