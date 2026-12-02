import { slug } from "@/features/supplier-ledger/ledger-files";
import type { OrderState } from "@/lib/api/reports-types";
import type { HistoryEvent, HistoryOrdersResponse, HistoryPayment, HistoryPaymentsResponse } from "@/lib/api/supplier-history-types";
import { formatNumber } from "@/lib/formatters";
import type { Currency } from "@/types/domain";

import { DOLLAR_COST_NOTE, dollarCostTotalText } from "../reports/dollar-cost";
import { OUTSTANDING_NOTE } from "../reports/order-reports/order-reports-file";
import { amountsText, type Column, money, perCurrency, rate, type ReportFile, type Section, summarySection } from "../reports/report-files";
import { supplierOrdersFile } from "../reports/supplier-orders/supplier-orders-file";
import { DERIVED_NOTE, EVENT_LABEL, HISTORY_NOTE, historyFilterLabel, MIGRATED, NOT_RECORDED } from "./history-logic";

// The Supplier History file (CSV, Excel, PDF): every event matching the filters (the API's all=1), never only the visible
// page. Amounts keep their own currency in the next column (events mix currencies, so the table has no money total);
// the summary counts events by type. The supplier is named, never coded (owner decision of 2026-11-25: no Supplier
// code in any Supplier History file; the profile keeps it).

const date = (header: string): Column => ({ header, date: true });
const text = (header: string): Column => ({ header });

export function historyFile(events: HistoryEvent[], options: { title: string; filename: string; filters: string; withSupplier: boolean }): ReportFile {
  const byType = new Map<string, number>();
  for (const event of events) byType.set(EVENT_LABEL[event.type], (byType.get(EVENT_LABEL[event.type]) ?? 0) + 1);
  return {
    title: options.title,
    filename: options.filename,
    filters: options.filters,
    sections: [
      summarySection([["Events", events.length], ...[...byType.entries()].map(([label, count]): [string, number] => [label, count])]),
      {
        sheet: "Events",
        title: "Events",
        columns: [
          date("Date"),
          text("Event"),
          ...(options.withSupplier ? [text("Supplier")] : []),
          text("PO"),
          text("Reference"),
          text("Currency"),
          text("Amount (signed)"),
          text("Amount (INR)"),
          text("Status"),
          text("Details"),
          text("Reason"),
          text("Recorded at"),
          text("Recorded by"),
        ],
        rows: events.map((event) => [
          event.date,
          EVENT_LABEL[event.type],
          ...(options.withSupplier ? [event.supplier.name] : []),
          event.po,
          event.reference,
          event.currency,
          event.amount,
          event.amountInr,
          event.status ?? null,
          event.details,
          event.reason,
          event.origin === "migrated" ? MIGRATED : event.recordedAt,
          event.origin === "migrated" ? null : (event.actor ?? NOT_RECORDED),
        ]),
      },
    ],
    notes: [HISTORY_NOTE, "Amounts are signed as the supplier ledger records them: + a credit (a payment), − a debit (an order's value). Agent payments are sea freight, outside the supplier ledger."],
  };
}

// The Orders and Payments tabs' files: one supplier's rows as the tab lists them, every row matching the tab's filters
// (the API's all=1), never only the visible page. `query` is the API query the rows were loaded with (historyQuery's:
// only valid filters, reversed dates swapped back), so the filters line names exactly what the file holds.

/**
 * The Orders tab's file: RPT-S1's rows of the supplier written as Supplier order details writes them (the tab shows the
 * same columns), one table per order currency and every order line, under the tab's own KPIs.
 */
export function historyOrdersFile(data: HistoryOrdersResponse, query: URLSearchParams, today: string): ReportFile {
  const { supplier, orders, byCurrency, dollarCost } = data;
  const file = supplierOrdersFile(
    {
      // That report's summary also needs INR totals this tab does not load: the zeros below only fill its shape, and the
      // summary is replaced by the tab's KPIs, so they never reach the file.
      suppliers: [{ supplier: { id: supplier.id, name: supplier.name }, orders: orders.total, byCurrency, dollarCost, landedCostInr: 0, rows: orders.rows }],
      summary: { suppliers: 1, orders: orders.total, byCurrency, dollarCost, paidInr: 0, landedCostInr: 0 },
      filter: {
        po: query.get("q"),
        supplierName: null,
        supplier: supplier.name,
        from: query.get("from"),
        to: query.get("to"),
        // historyQuery lets only the order states through.
        status: query.get("status") as OrderState | null,
        stage: null,
        currency: null,
        warehouse: null,
        paymentStatus: null,
      },
      options: { suppliers: [], warehouses: [] },
    },
    today,
  );
  return {
    ...file,
    title: `Supplier orders: ${supplier.name}`,
    filename: `supplier-orders-${slug(supplier.name)}-${today}`,
    sections: [
      summarySection([
        ["Orders", orders.total],
        ...byCurrency.flatMap((total): [string, number][] => [
          [`PO value (${total.currency})`, total.poValueCny],
          [`Order value (received) (${total.currency})`, total.orderValueCny],
          [`Paid (settled) (${total.currency})`, total.settledCny],
          [`Outstanding (${total.currency})`, total.outstandingCny],
        ]),
        ["Dollar cost (USD)", dollarCost.usd ?? dollarCostTotalText(dollarCost)],
      ]),
      ...file.sections.filter((section) => section.sheet !== "Summary"),
    ],
    notes: [OUTSTANDING_NOTE, DOLLAR_COST_NOTE],
  };
}

/** The Payments tab's status words: a held account first, then voided or active (an archive credit marked so). */
const paymentStatus = (p: HistoryPayment) => (p.held ? "On hold (pending review)" : p.voided ? "Voided" : p.source === "advance" ? "Active (archive)" : "Active");

function paymentsTable(currency: Currency, rows: HistoryPayment[]): Section {
  return {
    sheet: "Payments",
    title: `Payments in ${currency}`,
    columns: [
      date("Paid on"),
      text("Payment"),
      text("Mode"),
      text("Reference"),
      text("Recorded against (PO)"),
      text("Currency"),
      money("Amount", currency),
      rate("Rate", currency),
      money("INR equivalent", "INR"),
      text("Status"),
      text("Void reason"),
      text("Voided at"),
      text("Voided by"),
      money("Ledger credit", currency),
      money("Ledger void", currency),
      text(`Settles now (derived, ${currency})`),
      text("Recorded at"),
      text("Recorded by"),
    ],
    rows: rows.map((p) => [
      // As the tab: a payment still due shows its due date.
      p.paidOn ?? p.dueDate,
      p.source === "advance" ? "Legacy advance receipt" : p.kind,
      p.mode,
      p.reference || null,
      p.po,
      p.currency,
      p.amountCny,
      p.rateInr,
      p.amountInr,
      paymentStatus(p),
      p.voided ? p.voidReason || null : null,
      p.voided ? p.voidedAt : null,
      // The API sends "" when nobody was recorded (paymentView); the tab shows "Not recorded" then, and so does the file.
      p.voided ? p.voidedBy || NOT_RECORDED : null,
      p.ledgerCredit,
      p.ledgerVoid,
      p.settlesNow.length ? p.settlesNow.map((share) => `${share.po} ${formatNumber(share.amount, 2)}`).join("; ") : p.voided ? null : "Available credit",
      p.migrated ? MIGRATED : p.recordedAt,
      p.migrated ? null : (p.recordedBy ?? NOT_RECORDED),
    ]),
  };
}

/** The Payments tab's file: the supplier's payments, one table per currency, under the tab's own KPIs. */
export function historyPaymentsFile(data: HistoryPaymentsResponse, query: URLSearchParams, today: string): ReportFile {
  const { supplier, payments, totals } = data;
  return {
    title: `Supplier payments: ${supplier.name}`,
    filename: `supplier-payments-${slug(supplier.name)}-${today}`,
    filters: historyFilterLabel({ supplier: supplier.name, from: query.get("from"), to: query.get("to"), status: query.get("status"), q: query.get("q") }) ?? supplier.name,
    sections: [
      summarySection([
        ["Payments recorded (less their voids)", amountsText(totals.map((t) => ({ currency: t.currency, amount: t.active })))],
        ["Active payments", totals.reduce((n, t) => n + t.count, 0)],
        ["Voided", totals.reduce((n, t) => n + t.voided, 0)],
      ]),
      ...perCurrency(payments.rows).map(([currency, rows]) => paymentsTable(currency, rows)),
    ],
    notes: [
      HISTORY_NOTE,
      DERIVED_NOTE,
      "Ledger credit and void are signed as the supplier ledger records them: + a credit, − its void. A voided payment, and a held account's payments, count in no total.",
      "Sea-freight (agent) payments are in Landed cost: they are never the supplier's money.",
    ],
  };
}
