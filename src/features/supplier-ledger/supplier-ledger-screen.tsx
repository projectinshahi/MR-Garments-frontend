"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Callout, CardNote, KpiRow, SectionCard } from "@/components/shared/cards";
import { DataTable } from "@/components/shared/data-table";
import { FilterSelect } from "@/components/shared/filters";
import { PoLink } from "@/components/shared/po-link";
import { EmptyState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { ADVANCE_KIND_LABEL } from "@/features/deposits/advance-logic";
import { stageLabel } from "@/features/orders/order-status";
import { DASH, HELD_BALANCE, HELD_MESSAGE, MilestonePill, moneyOrDash, PaymentStatusPill } from "@/features/payments/money";
import { RecordPaymentDialog } from "@/features/payments/record-payment-dialog";
import { VoidPaymentButton } from "@/features/payments/void-payment";
import { ReportDownload } from "@/features/reports/report-actions";
import { describeFilters } from "@/features/reports/report-files";
import type { HeldAccount, LedgerEntry, LedgerEntryType, LedgerOrder } from "@/lib/api/ledger-types";
import { formatDate } from "@/lib/formatters";
import { cn } from "@/lib/utils";

import { AdjustmentDialog } from "./adjustment-dialog";
import type { SupplierLedgerData } from "./data/queries";
import { DepositsArchive } from "./deposits-archive";
import { AccountCard, amountOf, archiveColumns, right, statementColumns } from "./ledger-tables";
import { statementFile } from "./ledger-files";
import { ENTRY_LABEL, EXCLUDED_FROM_LEDGER, filterEntries, paymentChoice, type StatementFilters } from "./ledger-logic";

// One supplier's ledger (LED-1, D14): an account card per currency (signed), the statement newest first with the
// running balance, the orders' FIFO projection, held accounts' raw records, and the two read-only archives. Record
// payment (payments Enter), Void and Management adjustments (payments Full).

const ALL = "all";

const TABS = [
  { id: "statement", label: "Statement" },
  { id: "orders", label: "Orders" },
  { id: "advance", label: "Legacy advance history" },
  { id: "deposits", label: "Supplier deposits (archive)" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** A payment row's facts for its Void (PAY-3). */
const voidable = (entry: LedgerEntry, supplier: string) => ({
  id: entry.paymentId!,
  po: entry.payment?.memoPo ?? null,
  supplier,
  currency: entry.currency,
  kind: entry.payment?.kind ?? "Payment",
  payee: supplier,
  payeeRole: "supplier" as const,
  amountCny: entry.amount,
  status: "paid" as const,
  paidOn: entry.entryDate,
  dueDate: null,
  rateInr: entry.exchangeRate,
  amountInr: entry.amountInr,
  mode: entry.payment?.mode ?? null,
  reference: entry.payment?.reference ?? "",
});



/** Void (PAY-3) on a payment row: payments Full. */
const voidColumn = (supplier: string): ColumnDef<LedgerEntry> => ({
  id: "actions",
  header: "Actions",
  meta: { className: "w-[72px]" },
  cell: ({ row }) =>
    row.original.entryType === "payment" && row.original.paymentId ? <VoidPaymentButton payment={voidable(row.original, supplier)} voided={!!row.original.payment?.voided} /> : null,
});

const orderColumns = (linkPo: boolean): ColumnDef<LedgerOrder>[] => {
  const money = (value: number | null, order: LedgerOrder) => moneyOrDash(value, (v) => amountOf(v, order.currency));
  return [
    { accessorKey: "po", header: "PO", cell: ({ row }) => <PoLink po={row.original.po} linked={linkPo} /> },
    { accessorKey: "orderDate", header: "Order date", cell: ({ row }) => formatDate(row.original.orderDate) },
    { accessorKey: "stage", header: "Stage", cell: ({ row }) => stageLabel(row.original.stage) },
    { accessorKey: "valueCny", header: "Order value (received)", meta: right, cell: ({ row }) => money(row.original.valueCny, row.original) },
    { accessorKey: "settledCny", header: "Settled", meta: right, cell: ({ row }) => money(row.original.settledCny, row.original) },
    { accessorKey: "outstandingCny", header: "Outstanding", meta: right, cell: ({ row }) => money(row.original.outstandingCny, row.original) },
    { id: "status", header: "Status", cell: ({ row }) => <PaymentStatusPill status={row.original.paymentStatus} held={row.original.held} /> },
    {
      id: "deposit",
      header: "Deposit required",
      cell: ({ row }) =>
        row.original.depositRequiredCny == null ? (
          DASH
        ) : (
          <span className="flex flex-col items-start gap-1">
            {money(row.original.depositRequiredCny, row.original)}
            <MilestonePill status={row.original.depositStatus} />
          </span>
        ),
    },
  ];
};




/** A held account's raw legacy records (D4): read-only, counted nowhere. */
function HeldRecords({ held }: { held: HeldAccount }) {
  const money = (value: number) => amountOf(value, held.currency);
  return (
    <SectionCard title={`${held.currency} records pending review (read-only)`} aside={<CardNote size="sm">Not posted · counted in no total</CardNote>} titleGap="none">
      <div className="mt-3 flex flex-col gap-3 text-[13.5px]">
        <RawList title="Orders" items={held.orders.map((o) => `${o.po} · ${formatDate(o.orderDate)} · ${money(o.valueCny)} · ${stageLabel(o.stage)}`)} />
        <RawList
          title="Payments"
          items={held.payments.map((p) => `${p.paidOn ? formatDate(p.paidOn) : "due"} · ${p.po} · ${p.kind}${p.payeeRole === "agent" ? " (agent)" : ""} · ${money(p.amountCny)}${p.mode ? ` · ${p.mode}` : ""}${p.reference ? ` · ${p.reference}` : ""}`)}
        />
        <RawList title="Advance entries" items={held.advanceEntries.map((a) => `${formatDate(a.entryDate)} · ${ADVANCE_KIND_LABEL[a.kind as keyof typeof ADVANCE_KIND_LABEL] ?? a.kind} · ${money(a.amount)}${a.po ? ` · ${a.po}` : ""}`)} />
      </div>
    </SectionCard>
  );
}
function RawList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="font-bold">{title}</h3>
      {items.length ? (
        <ul className="mt-1 list-inside list-disc text-muted-foreground">
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-muted-foreground">None.</p>
      )}
    </div>
  );
}

const TYPE_OPTIONS = [
  { value: ALL, label: "All entries" },
  { value: "audit", label: "Voids and adjustments" },
  ...(Object.keys(ENTRY_LABEL) as LedgerEntryType[]).map((type) => ({ value: type, label: ENTRY_LABEL[type] })),
];

export function SupplierLedgerScreen({ data }: { data: SupplierLedgerData }) {
  const { ledger, advances, deposits, today, canEnter, canFull, linkPo } = data;
  const { supplier, accounts, entries, orders, held, currencyOptions } = ledger;
  const [tab, setTab] = useState<Tab>("statement");
  const [currency, setCurrency] = useState<string>(ALL);
  const [type, setType] = useState<string>(ALL);
  const filters: StatementFilters = { currency: currency === ALL ? null : currency, type: type === ALL ? null : (type as StatementFilters["type"]) };
  const shown = filterEntries(entries, filters);
  const currencies = [...new Set(entries.map((e) => e.currency))];
  const choice = paymentChoice(ledger);
  const label = describeFilters([`Supplier: ${supplier.name}`, filters.currency && `Currency: ${filters.currency}`, type !== ALL && `Entries: ${TYPE_OPTIONS.find((o) => o.value === type)?.label}`]);

  return (
    <>
      <PageHeader
        title={supplier.name}
        parent={{ label: "Supplier ledger", href: "/supplier-ledger" }}
        titleAddon={
          <>
            {supplier.code ? <span className="text-sm text-muted-foreground">{supplier.code}</span> : null}
            {supplier.status === "Inactive" ? <StatusPill tone="neutral">Inactive</StatusPill> : null}
          </>
        }
        actions={
          <>
            <ReportDownload file={() => statementFile(ledger, shown, label, today, advances)} />
            {canFull && currencyOptions.length ? (
              <AdjustmentDialog
                supplier={{ id: supplier.id, name: supplier.name, currency: supplier.currency, exchangeRate: supplier.exchangeRate, currencyOptions, balances: choice.balances }}
              >
                {/* Icon only on a phone, as Download report: three labelled actions leave no room for the title there. */}
                <Button type="button" variant="outline" size="header" className="max-sm:px-2.5">
                  <SlidersHorizontal aria-hidden className="size-4 sm:hidden" />
                  <span className="max-sm:sr-only">Adjust balance</span>
                </Button>
              </AdjustmentDialog>
            ) : null}
            {canEnter && supplier.status !== "Inactive" ? (
              <RecordPaymentDialog suppliers={[choice]} supplierId={supplier.id} canApprove={canFull}>
                <Button type="button" size="header" aria-label="+ Record payment" className="max-sm:px-3">
                  +<span className="max-sm:sr-only"> Record payment</span>
                </Button>
              </RecordPaymentDialog>
            ) : null}
          </>
        }
      />
      <PageContainer>
        {held.map((h) => (
          <Callout key={h.currency} tone="warning" size="sm" role="status">
            <strong>{HELD_MESSAGE}</strong> {h.currency}: {HELD_BALANCE}.{h.reason ? ` ${h.reason}${/[.!?]$/.test(h.reason.trim()) ? "" : "."}` : ""} Its records are listed below, read-only, and count in no
            total.
          </Callout>
        ))}
        {accounts.length ? (
          <KpiRow gap="sm">
            {accounts.map((account) => (
              <AccountCard key={account.currency} account={account} />
            ))}
          </KpiRow>
        ) : (
          <EmptyState title={`No entries on ${supplier.name}'s account yet.`} />
        )}

        <SectionCard titleGap="none" className="min-w-0">
          <div role="tablist" aria-label="Ledger sections" className="-mx-1 flex gap-1 overflow-x-auto border-b">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`ledger-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`ledger-panel-${t.id}`}
                onClick={() => setTab(t.id)}
                className={cn(
                  "shrink-0 border-b-2 px-3 py-2.5 text-sm font-bold whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`ledger-panel-${tab}`} aria-labelledby={`ledger-tab-${tab}`} className="mt-3">
            {tab === "statement" ? (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  {currencies.length > 1 ? (
                    <FilterSelect label="Currency" showLabel size="sm" value={currency} options={[{ value: ALL, label: "All currencies" }, ...currencies.map((c) => ({ value: c, label: c }))]} onValueChange={setCurrency} />
                  ) : null}
                  <FilterSelect label="Entries" showLabel size="sm" value={type} options={TYPE_OPTIONS} onValueChange={setType} />
                  <CardNote size="sm">Newest first · balance after each entry, by date</CardNote>
                </div>
                <DataTable
                  key={JSON.stringify(filters)}
                  columns={canFull ? [...statementColumns(linkPo, currencies.length > 1), voidColumn(supplier.name)] : statementColumns(linkPo, currencies.length > 1)}
                  data={shown}
                  getRowId={(entry) => entry.id}
                  size="sm"
                  header="tall"
                  emptyState={entries.length ? "No entries match these filters." : "No entries yet."}
                  pagination={{ pageSize: 15, itemLabel: "entries" }}
                />
              </>
            ) : tab === "orders" ? (
              <>
                <CardNote size="sm" className="mb-3 block">
                  Oldest first: the account settles them in this order. Outstanding is never below zero.
                </CardNote>
                <DataTable columns={orderColumns(linkPo)} data={orders} getRowId={(order) => order.id} size="sm" header="tall" emptyState="No orders for this supplier." />
              </>
            ) : tab === "advance" ? (
              advances === null ? (
                <EmptyState title="The legacy advance history couldn't be loaded." />
              ) : advances.entries.length === 0 ? (
                <EmptyState title="No legacy advance history." />
              ) : (
                <>
                  <CardNote size="sm" className="mb-3 block">
                    Archive, read-only: advance receipts are on the account as payments, except any marked {EXCLUDED_FROM_LEDGER}; the other rows are
                    kept for reference only.
                  </CardNote>
                  <DataTable columns={archiveColumns} data={advances.entries} getRowId={(entry) => entry.id} size="sm" header="tall" pagination={{ pageSize: 15, itemLabel: "entries" }} />
                </>
              )
            ) : deposits === null ? (
              <EmptyState title="The supplier deposits couldn't be loaded." />
            ) : (
              <DepositsArchive statement={deposits} />
            )}
          </div>
        </SectionCard>

        {held.map((h) => (
          <HeldRecords key={h.currency} held={h} />
        ))}
      </PageContainer>
    </>
  );
}
