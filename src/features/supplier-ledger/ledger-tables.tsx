"use client";

import type { ColumnDef } from "@tanstack/react-table";

import { KpiCard } from "@/components/shared/cards";
import { DataTable } from "@/components/shared/data-table";
import { PoLink } from "@/components/shared/po-link";
import { StatusPill } from "@/components/shared/status-pill";
import { ADVANCE_KIND_LABEL } from "@/features/deposits/advance-logic";
import { BalanceFigure, balanceText, DASH, HELD_BALANCE, HELD_MESSAGE, moneyOrDash } from "@/features/payments/money";
import type { AdvanceArchiveEntry } from "@/lib/api/deposits-types";
import type { LedgerAccount, LedgerEntry } from "@/lib/api/ledger-types";
import { formatDate, formatDateTime, formatINR, formatMoney, formatRateInr } from "@/lib/formatters";
import { cn } from "@/lib/utils";

import { entryLabel, entryTone, EXCLUDED_FROM_LEDGER, isZeroOrderEntry, NO_CHANGE, NOTHING_RECEIVED, reasonOf, signed, ZERO_ORDER_PILL } from "./ledger-logic";

// The supplier ledger's read-only tables and account card, without the ledger page's Record payment, Void and
// Adjustment dialogs: the supplier pages and order reports show these and so don't download those dialogs.

export const right = { align: "right" } as const;
export const amountOf = (value: number, currency: string) => formatMoney(value, currency, { decimals: 2 });

/** What the entry carries besides its amount: the payment's mode and reference, a legacy PO memo, a reason, before/after. */
function EntryDetails({ entry }: { entry: LedgerEntry }) {
  const reason = reasonOf(entry);
  const parts = [
    entry.payment?.mode,
    entry.payment?.reference,
    entry.payment?.memoPo ? `recorded against ${entry.payment.memoPo}` : null,
    entry.advance ? `legacy advance receipt${entry.advance.reference ? ` · ${entry.advance.reference}` : ""}` : null,
  ].filter(Boolean);
  return (
    <span className="flex flex-col gap-0.5">
      {parts.length ? <span>{parts.join(" · ")}</span> : null}
      {reason ? <span>Reason: {reason}</span> : null}
      {entry.entryType === "adjustment" && entry.balanceBefore !== null && entry.balanceAfter !== null ? (
        <span className="text-muted-foreground">
          {/* The account's balance at the moment the adjustment was recorded (it may be dated earlier: the Balance after column is by date). */}
          When recorded: {balanceText(entry.balanceBefore, entry.currency)} → {balanceText(entry.balanceAfter, entry.currency)}
        </span>
      ) : null}
      {entry.payment?.voided ? (
        <span className="text-danger">
          Voided{entry.payment.voidedBy ? ` by ${entry.payment.voidedBy}` : ""}
          {entry.payment.voidedAt ? `, ${formatDateTime(entry.payment.voidedAt)}` : ""}
        </span>
      ) : null}
      {!parts.length && !reason && !entry.payment?.voided ? DASH : null}
    </span>
  );
}

/** The statement's columns, read-only; the ledger page adds Void to them. */
export const statementColumns = (linkPo: boolean, manyCurrencies: boolean): ColumnDef<LedgerEntry>[] => [
  { accessorKey: "entryDate", header: "Date", cell: ({ row }) => formatDate(row.original.entryDate) },
  {
    accessorKey: "entryType",
    header: "Type",
    cell: ({ row }) => (
      <span className="flex flex-col items-start gap-1">
        <StatusPill tone={entryTone(row.original)}>
          {isZeroOrderEntry(row.original) ? ZERO_ORDER_PILL[row.original.entryType as keyof typeof ZERO_ORDER_PILL] : entryLabel(row.original)}
        </StatusPill>
        {isZeroOrderEntry(row.original) ? <span className="text-xs text-muted-foreground">{NOTHING_RECEIVED}</span> : null}
        {row.original.payment?.voided ? <StatusPill tone="danger">Voided</StatusPill> : null}
        {row.original.origin === "backfill" ? <span className="text-xs text-muted-foreground">Migrated</span> : null}
      </span>
    ),
  },
  ...(manyCurrencies ? [{ accessorKey: "currency", header: "Currency" } satisfies ColumnDef<LedgerEntry>] : []),
  { accessorKey: "po", header: "PO", cell: ({ row }) => (row.original.po ? <PoLink po={row.original.po} linked={linkPo && row.original.orderId !== null} /> : DASH) },
  { id: "details", header: "Details", meta: { className: "min-w-[130px] max-w-[280px] whitespace-normal" }, cell: ({ row }) => <EntryDetails entry={row.original} /> },
  {
    accessorKey: "amount",
    header: "Amount",
    meta: right,
    cell: ({ row }) =>
      // A zero-value order posting moves no money: "No change", never a green "+¥0.00" that could read as a payment.
      isZeroOrderEntry(row.original) ? (
        <span className="whitespace-nowrap text-muted-foreground">{NO_CHANGE}</span>
      ) : (
        <span className={cn("font-bold whitespace-nowrap", row.original.amount < 0 ? "text-danger" : "text-success")}>{signed(row.original.amount, (v) => amountOf(v, row.original.currency))}</span>
      ),
  },
  { accessorKey: "exchangeRate", header: "Rate (INR)", meta: right, cell: ({ row }) => (row.original.currency === "INR" || row.original.exchangeRate === null ? DASH : formatRateInr(row.original.exchangeRate)) },
  { accessorKey: "amountInr", header: "INR", meta: right, cell: ({ row }) => moneyOrDash(row.original.amountInr === null ? null : Math.abs(row.original.amountInr), (v) => formatINR(v, 2)) },
  { accessorKey: "runningBalance", header: "Balance after", meta: right, cell: ({ row }) => <BalanceFigure balance={row.original.runningBalance} currency={row.original.currency} /> },
  {
    id: "recorded",
    header: "Recorded",
    cell: ({ row }) => (
      // May wrap (name, then date and time): at 1440 px the Actions column then fits without a sideways scroll.
      <span className="block min-w-[88px] text-xs text-muted-foreground">
        {row.original.recordedBy || "–"}
        <span className="block">{formatDateTime(row.original.recordedAt)}</span>
      </span>
    ),
  },
];

export const archiveColumns: ColumnDef<AdvanceArchiveEntry>[] = [
  { accessorKey: "entryDate", header: "Date", cell: ({ row }) => formatDate(row.original.entryDate) },
  {
    accessorKey: "kind",
    header: "Kind",
    cell: ({ row }) => {
      const label = ADVANCE_KIND_LABEL[row.original.kind] ?? row.original.kind;
      if (!row.original.exclusionReason) return label;
      // A receipt the owner excluded (a duplicate, a test entry): kept here as recorded, never on the account. Status and
      // reason sit in this early column so they show without scrolling the table on a phone.
      return (
        <span className="flex min-w-[190px] flex-col items-start gap-1">
          {label}
          <StatusPill tone="warning">{EXCLUDED_FROM_LEDGER}</StatusPill>
          <span className="text-[12.5px] leading-[16px] whitespace-normal text-muted-foreground">{row.original.exclusionReason}</span>
        </span>
      );
    },
  },
  { accessorKey: "po", header: "PO", cell: ({ row }) => row.original.po || DASH },
  {
    accessorKey: "amount",
    header: "Amount",
    meta: right,
    cell: ({ row }) => <span className={row.original.exclusionReason ? "text-muted-foreground" : undefined}>{amountOf(row.original.amount, row.original.currency)}</span>,
  },
  { accessorKey: "exchangeRate", header: "Rate (INR)", meta: right, cell: ({ row }) => (row.original.exchangeRate === null ? DASH : formatRateInr(row.original.exchangeRate)) },
  { accessorKey: "amountInr", header: "INR", meta: right, cell: ({ row }) => moneyOrDash(row.original.amountInr, (v) => formatINR(v, 2)) },
  { accessorKey: "mode", header: "Mode", cell: ({ row }) => row.original.mode || DASH },
  { accessorKey: "reference", header: "Reference", cell: ({ row }) => row.original.reference || DASH },
  { accessorKey: "notes", header: "Notes", cell: ({ row }) => row.original.notes || DASH },
  { accessorKey: "recordedBy", header: "Recorded by", cell: ({ row }) => row.original.recordedBy || DASH },
];

/** A read-only statement (no Void), newest first: the supplier report (RPT-5D) and the order report (RPT-O1) show it. */
export function LedgerStatementTable({ entries, linkPo, pageSize = 15 }: { entries: LedgerEntry[]; linkPo: boolean; pageSize?: number }) {
  const manyCurrencies = new Set(entries.map((e) => e.currency)).size > 1;
  return (
    <DataTable
      columns={statementColumns(linkPo, manyCurrencies)}
      data={entries}
      getRowId={(entry) => entry.id}
      size="sm"
      header="tall"
      emptyState="No entries yet."
      pagination={{ pageSize, itemLabel: "entries" }}
    />
  );
}

export function AccountCard({ account }: { account: LedgerAccount }) {
  const money = (value: number | null) => moneyOrDash(value, (v) => amountOf(v, account.currency));
  return (
    <KpiCard
      size="xs"
      label={`${account.currency} account`}
      value={account.held || account.balanceCny === null ? <span className="text-xl">{HELD_BALANCE}</span> : <BalanceFigure balance={account.balanceCny} currency={account.currency} inline />}
      sub={account.held ? HELD_MESSAGE : `Credits ${money(account.creditsCny)} · debits ${money(account.debitsCny)} · ${account.openOrders} open order${account.openOrders === 1 ? "" : "s"}`}
    />
  );
}
