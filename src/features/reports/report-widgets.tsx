"use client";

import type { CellContext, ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { Fragment, useId, useState } from "react";

import { LinkPending, useNavigate } from "@/components/layout/navigation-progress";
import { DataTable } from "@/components/shared/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { BalanceFigure, moneyOrDash } from "@/features/payments/money";
import { formatINR, formatMoney, formatMoneyList, formatNumber, formatQty, formatShortDate } from "@/lib/formatters";

import type { LandedCostByMonthReport, OrderedVsReceivedReport, OrderStatusReport, PaymentsPerSupplierReport } from "./data/queries";
import { monthLabel } from "./report-logic";

// Tables of the reports (the INR chart is in report-charts.tsx, off the pages without a chart). Client-side because column definitions and value formatters are
// functions. Column widths place each column where its reference has it; one column per table takes the rest.

const DASH = "–";
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

type LateOrder = OrderStatusReport["late"][number];

/** "Late orders" (33): bordered table inside the card. */
export function LateOrdersTable({ rows }: { rows: LateOrder[] }) {
  const columns: ColumnDef<LateOrder>[] = [
    { accessorKey: "po", header: "PO", meta: { className: "w-[105px] font-bold" } },
    { accessorKey: "supplier", header: "Supplier" },
    { accessorKey: "due", header: "Due", meta: { className: "w-[91px]" }, cell: ({ row }) => formatShortDate(row.original.due) },
    {
      accessorKey: "lateDays",
      header: "Late by",
      meta: { className: "w-[105px]" },
      cell: ({ row }) => <StatusPill tone="danger">{days(row.original.lateDays)}</StatusPill>,
    },
  ];
  return <DataTable columns={columns} data={rows} getRowId={(row) => row.orderId} size="sm" header="tall" />;
}

type ReceivedLine = OrderedVsReceivedReport["lines"][number];

/** Ordered vs received (35): short is red and bold above zero; payment Reduced (something short) or Full. */
export function ReceivedTable({ lines }: { lines: ReceivedLine[] }) {
  const columns: ColumnDef<ReceivedLine>[] = [
    { accessorKey: "po", header: "PO", meta: { className: "w-[115px] font-bold" } },
    { accessorKey: "supplier", header: "Supplier", meta: { className: "w-[234px]" } },
    { accessorKey: "item", header: "Item", meta: { className: "w-[155px]" } },
    { accessorKey: "ordered", header: "Ordered", cell: ({ row }) => formatQty(row.original.ordered, row.original.unit) },
    {
      accessorKey: "received",
      header: "Received",
      meta: { align: "right", className: "w-[123px]" },
      cell: ({ row }) => formatQty(row.original.received, row.original.unit),
    },
    {
      accessorKey: "short",
      header: "Short",
      meta: { align: "right", className: "w-[98px]" },
      cell: ({ row }) => (row.original.short > 0 ? <span className="font-bold text-danger">{formatQty(row.original.short, row.original.unit)}</span> : "0"),
    },
    {
      accessorKey: "shortValueCny",
      header: "Value of short",
      meta: { align: "right", className: "w-[152px]" },
      cell: ({ row }) => (row.original.shortValueCny === null ? DASH : formatMoney(row.original.shortValueCny, row.original.currency)),
    },
    {
      id: "payment",
      header: "Payment",
      meta: { className: "w-[134px]" },
      cell: ({ row }) => (row.original.short > 0 ? <StatusPill tone="danger">Reduced</StatusPill> : <StatusPill tone="success">Full</StatusPill>),
    },
  ];
  return <DataTable columns={columns} data={lines} getRowId={(row) => row.orderLineId} size="sm" header="tall" />;
}

type SupplierRow = PaymentsPerSupplierReport["suppliers"][number];

type Totals = PaymentsPerSupplierReport["totalsByCurrency"];

/** How many of a row's open POs the Orders cell lists before "See more". */
export const SHOWN_POS = 3;

/**
 * The Orders cell: the first POs, then "See more (+N)", which lists the rest in place, and "See less", which folds them
 * back. The money columns take most of the row, so at 1440 px the POs wrap about one per line; three keep a supplier
 * with many orders to a few lines. A module-level component, so its open state survives the table re-rendering, and a
 * click on the button never opens the supplier's detail, as the rest of the row does.
 */
function SupplierOrdersCell({ row }: CellContext<SupplierRow, unknown>) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const pos = row.original.orders;
  const more = pos.length - SHOWN_POS;
  return (
    <div className="flex flex-col gap-0.5 whitespace-normal">
      {/* A PO never breaks at its hyphen ("PO-" / "2055"): lines break only after a comma. */}
      <span id={id}>
        {(open || more <= 0 ? pos : pos.slice(0, SHOWN_POS)).map((po, index) => (
          <Fragment key={po}>
            {index ? ", " : null}
            <span className="whitespace-nowrap">{po}</span>
          </Fragment>
        ))}
      </span>
      {more > 0 ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          // A taller hit area (py-1 -my-1, same layout): a near miss on a phone would hit the row, which opens the supplier.
          className="-my-1 w-fit rounded-sm py-1 text-[12.5px] leading-[18px] font-bold text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(!open);
          }}
        >
          {open ? "See less" : `See more (+${formatNumber(more)})`}
        </button>
      ) : null}
    </div>
  );
}

/**
 * Payments per supplier (37), with the totals row. A row per supplier and currency: its open orders' value, settled
 * and outstanding (the ledger's FIFO projection) and its signed ledger balance; each amount in its row's currency,
 * and the totals one per currency ("¥5,800 · $200"), never added together, held accounts left out. INR is one total.
 * The supplier name and the row open the supplier's detail (RPT-5D) with the report's filters (`query`).
 */
export function SupplierPaymentsTable({ rows, totals, query }: { rows: SupplierRow[]; totals: Totals; query: string }) {
  const navigate = useNavigate();
  const detail = (row: SupplierRow) => `/reports/payments-per-supplier/${row.supplierId}${query}`;
  const each = (pick: (total: Totals[number]) => number) => formatMoneyList(totals.map((total) => ({ currency: total.currency, amount: pick(total) })));
  const orders = totals.reduce((sum, total) => sum + total.orders, 0);
  const columns: ColumnDef<SupplierRow>[] = [
    {
      accessorKey: "supplier",
      header: "Supplier",
      meta: { className: "w-[287px] font-bold" },
      // The row opens the detail too; the link keeps it keyboard-reachable. Stopping its click avoids a second navigation.
      cell: ({ row }) => (
        <Link
          href={detail(row.original)}
          onClick={(event) => event.stopPropagation()}
          className="rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {row.original.supplier}
          <LinkPending />
        </Link>
      ),
      footer: "Total",
    },
    { id: "orders", header: "Orders", cell: SupplierOrdersCell, footer: `${orders} open order${orders === 1 ? "" : "s"}` },
    {
      accessorKey: "orderValueCny",
      header: "Order value (received)",
      meta: { align: "right", className: "w-[146px]" },
      cell: ({ row }) => formatMoney(row.original.orderValueCny, row.original.currency),
      footer: each((total) => total.orderValueCny),
    },
    {
      // The open orders' FIFO-settled part; a held account (pending review) has no figures.
      accessorKey: "settledCny",
      header: "Settled",
      meta: { align: "right", className: "w-[146px]" },
      cell: ({ row }) => moneyOrDash(row.original.settledCny, (v) => formatMoney(v, row.original.currency)),
      footer: each((total) => total.settledCny),
    },
    {
      accessorKey: "outstandingCny",
      header: "Outstanding",
      meta: { align: "right", className: "w-[146px]" },
      cell: ({ row }) => moneyOrDash(row.original.outstandingCny, (v) => formatMoney(v, row.original.currency)),
      footer: each((total) => total.outstandingCny),
    },
    {
      accessorKey: "paidInr",
      header: "Paid in INR",
      meta: { align: "right", className: "w-[150px]" },
      cell: ({ row }) => moneyOrDash(row.original.paidInr, (v) => formatINR(v)),
      footer: formatINR(totals.reduce((sum, total) => sum + total.paidInr, 0)),
    },
    {
      // The ledger account, signed: available with the supplier (+), settled (0) or payable to the supplier (−).
      accessorKey: "balanceCny",
      header: "Supplier balance",
      meta: { align: "right", className: "w-[170px]" },
      cell: ({ row }) => <BalanceFigure balance={row.original.balanceCny} currency={row.original.currency} held={row.original.held} />,
      footer: `${each((total) => total.payableCny)} payable`,
    },
  ];
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(row) => `${row.supplierId}-${row.currency}`}
      onRowClick={(row) => navigate(detail(row))}
      density="snug"
      size="sm"
      header="tall"
    />
  );
}

export type MonthCost = LandedCostByMonthReport["months"][number];
const perPieceLabel = (value: number | null) => (value === null ? DASH : formatINR(value, 2));

/** "By month" (38), with the totals row. */
export function MonthTable({ months, totals }: Pick<LandedCostByMonthReport, "months" | "totals">) {
  const columns: ColumnDef<MonthCost>[] = [
    {
      accessorKey: "month",
      header: "Month",
      cell: ({ row }) => `${monthLabel(row.original.month)}${row.original.soFar ? " (so far)" : ""}`,
      footer: "Total",
    },
    {
      accessorKey: "pieces",
      header: "Pieces",
      meta: { align: "right", className: "w-[120px]" },
      cell: ({ row }) => formatNumber(row.original.pieces),
      footer: formatNumber(totals.pieces),
    },
    {
      accessorKey: "landedCostInr",
      header: "Landed cost",
      meta: { align: "right", className: "w-[135px]" },
      cell: ({ row }) => (row.original.landedCostInr > 0 ? formatINR(row.original.landedCostInr) : DASH),
      footer: formatINR(totals.landedCostInr),
    },
    {
      accessorKey: "perPieceInr",
      header: "Per piece",
      meta: { align: "right", className: "w-[110px]" },
      cell: ({ row }) => perPieceLabel(row.original.perPieceInr),
      footer: perPieceLabel(totals.perPieceInr),
    },
  ];
  return <DataTable columns={columns} data={months} getRowId={(row) => row.month} density="snug" size="sm" header="tall" />;
}
