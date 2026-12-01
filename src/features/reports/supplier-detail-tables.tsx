"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, use, useEffect, useState, useTransition } from "react";

import { useNavigate, useReportPending } from "@/components/layout/navigation-progress";
import { DataTable } from "@/components/shared/data-table";
import { type FilterOption, FilterSelect } from "@/components/shared/filters";
import { orderHref, PoLink } from "@/components/shared/po-link";
import { EmptyState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { optionParam } from "@/features/calendar/params";
import { orderStatus } from "@/features/orders/order-status";
import { moneyOrDash, PaymentStatus, PaymentStatusPill, paymentType } from "@/features/payments/money";
import { apiClient } from "@/lib/api/client";
import { handleApiError } from "@/lib/feedback";
import { formatDate, formatINR, formatMoney, formatQty } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { STAGES } from "@/types/domain";

import type { SupplierPaymentDetail } from "./data/queries";
import { detailQuery, PAGE_PARAMS, withParams } from "./data/supplier-detail-params";

// The supplier detail's lists (RPT-5D). The server loads one page of each; the pagers, the payment dates and the stage
// filter write the URL, and the browser loads that query's lists (SupplierDetailUrlProvider). A filter change goes back
// to that list's page 1. Supplier history's lists use the same controls with DetailUrlProvider: the server page reloads.

const DASH = "–";

/** A value from the server that the client may change ahead of it: the server's next value (Back too) replaces it. */
function useAhead(value: string) {
  const [ahead, setAhead] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setAhead(value);
  }
  return [ahead, setAhead] as const;
}

type Lists = Pick<SupplierPaymentDetail, "payments" | "orders" | "lines">;
type DetailUrl = {
  query: URLSearchParams;
  update: (changes: Record<string, string | null>) => void;
  /** The supplier detail's lists loaded in the browser for the URL's query; null: the server's (the lists' own `list`). */
  lists: Lists | null;
};
const DetailUrlContext = createContext<DetailUrl | null>(null);

export function useDetailUrl() {
  const url = use(DetailUrlContext);
  if (!url) throw new Error("useDetailUrl needs a DetailUrlProvider");
  return url;
}

/**
 * The page's query for the list controls inside. `update` pushes the next URL (scroll kept, progress bar shown) and
 * holds it as the query at once, so a second change made while the page reloads builds on the first.
 */
export function DetailUrlProvider({ base, search, children }: { base: string; search: string; children: React.ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  useReportPending(isPending);
  const [query, setQuery] = useAhead(search);
  const update = (changes: Record<string, string | null>) => {
    const next = withParams(query, changes);
    setQuery(next);
    startTransition(() => router.push(next ? `${base}?${next}` : base, { scroll: false }));
  };
  return <DetailUrlContext value={{ query: new URLSearchParams(query), update, lists: null }}>{children}</DetailUrlContext>;
}

/**
 * The supplier detail's (RPT-5D) query for the list controls inside, and the lists for it. `update` changes the URL with
 * history.pushState: Next keeps useSearchParams in sync and the page is not rendered on the server again. The browser
 * then loads RPT-5D for that query and shows its lists (RPT-5D computes each page's figures, nothing is added up
 * here); the profile, KPIs, ledger and history above don't depend on the list parameters, so nothing else is loaded.
 * Back and Forward show the lists of the URL they return to (the server's own lists without a load). A new page from
 * the server (a refresh, or arriving with another query) replaces anything loaded. The progress bar shows while a load
 * runs; a failed one is reported and the lists stay as they were.
 */
export function SupplierDetailUrlProvider({
  base,
  search,
  supplierId,
  children,
}: {
  base: string;
  search: string;
  supplierId: string;
  children: React.ReactNode;
}) {
  const url = useSearchParams().toString();
  // Activity keeps a visited page mounted (hidden) while the URL is another page's: only this page's URL counts. Any
  // case: a typed or pasted address may spell the supplier's id in capitals (base uses the stored lower-case id).
  const here = usePathname().toLowerCase() === base.toLowerCase();
  const [loaded, setLoaded] = useState<{ search: string; query: string; lists: Lists | null } | null>(null);
  const fromServer = loaded?.search === search ? loaded : null;
  const query = here ? url : (fromServer?.query ?? search);
  const loading = query !== search && fromServer?.query !== query;
  useReportPending(loading);
  useEffect(() => {
    if (!loading) return;
    let current = true;
    const save = (lists: Lists | null) => current && setLoaded({ search, query, lists });
    apiClient
      .get<SupplierPaymentDetail>(`/reports/payments-per-supplier/${encodeURIComponent(supplierId)}${detailQuery(new URLSearchParams(query))}`)
      .then(({ payments, orders, lines }) => save({ payments, orders, lines }))
      .catch((error: unknown) => {
        if (!current) return;
        handleApiError(error);
        // The lists stay as they were (the last ones loaded, else the server's), and so does the address bar: back to
        // that query, so the URL, the controls and the table agree again (a later click retries the same page).
        const last = fromServer?.query ?? search;
        window.history.replaceState(null, "", last ? `${base}?${last}` : base);
      });
    return () => {
      current = false;
    };
  }, [loading, query, search, supplierId, base, fromServer?.query]);
  // Built on the address bar, not the last render: a second change made before the first has redrawn builds on it.
  const update = (changes: Record<string, string | null>) => {
    const next = withParams(window.location.search.slice(1), changes);
    window.history.pushState(null, "", next ? `${base}?${next}` : base);
  };
  const lists = query === search ? null : (fromServer?.lists ?? null);
  return <DetailUrlContext value={{ query: new URLSearchParams(query), update, lists }}>{children}</DetailUrlContext>;
}

export type List<T> = { rows: T[]; total: number; page: number; pageSize: number };

type PagedTableProps<T> = {
  list: List<T>;
  columns: ColumnDef<T>[];
  /** The list's page in the URL (1-based; page 1 leaves it out). */
  param: string;
  /** Plural noun: "Showing 1 to 10 of 24 payments". */
  itemLabel: string;
  /** EmptyState title when the list has no records (for these filters). */
  empty: string;
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
};

/** One server-paged list, on the page the server loaded. */
export function PagedTable<T>({ list, columns, param, itemLabel, empty, getRowId, onRowClick }: PagedTableProps<T>) {
  const { update } = useDetailUrl();
  if (list.total === 0) return <EmptyState title={empty} />;
  if (list.rows.length === 0) {
    // A page past the end (an old or hand-edited URL): the API sends no rows and the real total.
    return (
      <EmptyState
        title={`No ${itemLabel} on page ${list.page}.`}
        action={
          <Button variant="outline" onClick={() => update({ [param]: null })}>
            Go to page 1
          </Button>
        }
      />
    );
  }
  return (
    <DataTable
      columns={columns}
      data={list.rows}
      getRowId={getRowId}
      onRowClick={onRowClick}
      size="sm"
      header="tall"
      pagination={{
        pageSize: list.pageSize,
        rowCount: list.total,
        pageIndex: list.page - 1,
        itemLabel,
        onPageChange: (index) => update({ [param]: index ? String(index + 1) : null }),
      }}
    />
  );
}

type Payment = SupplierPaymentDetail["payments"]["rows"][number];

/** `emptyFiltered`: the empty text while the URL has payment dates. */
export function SupplierPaymentsList({ list, linkPos, empty, emptyFiltered }: { list: List<Payment>; linkPos: boolean; empty: string; emptyFiltered?: string }) {
  const { query, lists } = useDetailUrl();
  const filtered = query.has("paymentFrom") || query.has("paymentTo");
  const columns: ColumnDef<Payment>[] = [
    { id: "reference", header: "Reference", cell: ({ row }) => <span title={row.original.id}>{row.original.id.slice(0, 8)}</span> },
    {
      id: "date",
      header: "Date",
      cell: ({ row }) => {
        const { paidOn, dueDate } = row.original;
        return paidOn ? formatDate(paidOn) : dueDate ? `due ${formatDate(dueDate)}` : DASH;
      },
    },
    // An orderless supplier payment has no PO; a legacy one keeps the order it was recorded against (a memo).
    { accessorKey: "po", header: "PO", cell: ({ row }) => (row.original.po ? <PoLink po={row.original.po} linked={linkPos} /> : DASH) },
    { accessorKey: "kind", header: "Type", cell: ({ row }) => paymentType(row.original) },
    { accessorKey: "mode", header: "Method", cell: ({ row }) => row.original.mode || DASH },
    { accessorKey: "currency", header: "Currency" },
    {
      accessorKey: "amountCny",
      header: "Amount",
      meta: { align: "right" },
      cell: ({ row }) => <span className={cn(row.original.voided && "text-muted-foreground line-through")}>{formatMoney(row.original.amountCny, row.original.currency)}</span>,
    },
    {
      accessorKey: "amountInr",
      header: "INR",
      meta: { align: "right" },
      cell: ({ row }) => (row.original.amountInr === null ? DASH : formatINR(row.original.amountInr)),
    },
    { accessorKey: "status", header: "Status", cell: ({ row }) => <PaymentStatus payment={row.original} /> },
  ];
  return (
    <PagedTable
      list={lists?.payments ?? list}
      columns={columns}
      param={PAGE_PARAMS.payments}
      itemLabel="payments"
      empty={(filtered && emptyFiltered) || empty}
      getRowId={(row) => row.id}
    />
  );
}

type Order = SupplierPaymentDetail["orders"]["rows"][number];

const money =
  (pick: (order: Order) => number | null) =>
  ({ row }: { row: { original: Order } }) =>
    moneyOrDash(pick(row.original), (v) => formatMoney(v, row.original.currency));

/** `emptyFiltered`: the empty text while the URL has a stage. */
export function SupplierOrdersList({
  list,
  linkPos,
  today,
  empty,
  emptyFiltered,
}: {
  list: List<Order>;
  linkPos: boolean;
  today: string;
  empty: string;
  emptyFiltered?: string;
}) {
  const navigate = useNavigate();
  const { query, lists } = useDetailUrl();
  const columns: ColumnDef<Order>[] = [
    {
      accessorKey: "po",
      header: "PO",
      // The row opens the order too; the link keeps it keyboard-reachable. Stopping its click avoids a second navigation.
      cell: ({ row }) => (
        <span onClick={(event) => event.stopPropagation()}>
          <PoLink po={row.original.po} linked={linkPos} />
        </span>
      ),
    },
    { accessorKey: "orderDate", header: "Order date", cell: ({ row }) => formatDate(row.original.orderDate) },
    { accessorKey: "deliveryDate", header: "Expected delivery", cell: ({ row }) => formatDate(row.original.deliveryDate) },
    {
      id: "quantity",
      header: "Total quantity",
      cell: ({ row }) => row.original.quantities.map((q) => formatQty(q.quantity, q.unit)).join(" · ") || DASH,
    },
    { accessorKey: "orderValueCny", header: "Order value (received)", meta: { align: "right" }, cell: money((o) => o.orderValueCny) },
    // The ledger's FIFO projection: settled from the supplier's account oldest first; outstanding = value - settled.
    { accessorKey: "settledCny", header: "Settled", meta: { align: "right" }, cell: money((o) => o.settledCny) },
    { accessorKey: "outstandingCny", header: "Outstanding", meta: { align: "right" }, cell: money((o) => o.outstandingCny) },
    { id: "payment", header: "Payment", cell: ({ row }) => <PaymentStatusPill status={row.original.paymentStatus} held={row.original.held} /> },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => {
        const status = orderStatus(row.original, today);
        return <StatusPill tone={status.tone}>{status.label}</StatusPill>;
      },
    },
  ];
  return (
    <PagedTable
      list={lists?.orders ?? list}
      columns={columns}
      param={PAGE_PARAMS.orders}
      itemLabel="orders"
      empty={(query.has("stage") && emptyFiltered) || empty}
      getRowId={(row) => row.id}
      onRowClick={linkPos ? (order) => navigate(orderHref(order.po)) : undefined}
    />
  );
}

type Line = SupplierPaymentDetail["lines"]["rows"][number];

export function SupplierLinesList({ list, linkPos, empty }: { list: List<Line>; linkPos: boolean; empty: string }) {
  const { lists } = useDetailUrl();
  const columns: ColumnDef<Line>[] = [
    { accessorKey: "item", header: "Product", meta: { className: "font-bold" } },
    { accessorKey: "po", header: "PO", cell: ({ row }) => <PoLink po={row.original.po} linked={linkPos} /> },
    // The amount is received quantity x rate (API amountCny), so both quantities show: ordered is the estimate.
    { accessorKey: "quantity", header: "Ordered", meta: { align: "right" }, cell: ({ row }) => formatQty(row.original.quantity, row.original.unit) },
    { accessorKey: "received", header: "Received", meta: { align: "right" }, cell: ({ row }) => formatQty(row.original.received, row.original.unit) },
    {
      accessorKey: "rateCny",
      header: "Unit rate",
      meta: { align: "right" },
      cell: ({ row }) => formatMoney(row.original.rateCny, row.original.currency, { decimals: 2 }),
    },
    { accessorKey: "amountCny", header: "Total (received)", meta: { align: "right" }, cell: ({ row }) => formatMoney(row.original.amountCny, row.original.currency) },
    { accessorKey: "currency", header: "Currency" },
  ];
  return (
    <PagedTable list={lists?.lines ?? list} columns={columns} param={PAGE_PARAMS.lines} itemLabel="order lines" empty={empty} getRowId={(row) => row.orderLineId} />
  );
}

const fieldBox =
  "flex h-10 items-center gap-[9px] rounded-lg border bg-card pr-2 pl-[15px] focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25";
const fieldInput = "h-full bg-transparent text-sm text-label outline-none";

/** One payment date field: what is typed shows at once; the URL changes once the date is complete. */
function DateField({ label, param, min, max }: { label: string; param: "paymentFrom" | "paymentTo"; min?: string; max?: string }) {
  const { query, update } = useDetailUrl();
  const [value, setValue] = useAhead(query.get(param) ?? "");
  return (
    <label className={fieldBox}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(event) => {
          const next = event.target.value;
          setValue(next);
          // Typing a year passes through 0002, 0020 and 0202: wait for the real one.
          if (next === "" || /^[1-9]/.test(next)) update({ [param]: next || null, [PAGE_PARAMS.payments]: null });
        }}
        className={fieldInput}
      />
    </label>
  );
}

/** Payment date range (?paymentFrom, ?paymentTo) and Clear. */
export function PaymentDateFilter() {
  const { query, update } = useDetailUrl();
  const from = query.get("paymentFrom") ?? undefined;
  const to = query.get("paymentTo") ?? undefined;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <DateField label="From" param="paymentFrom" max={to} />
      <DateField label="To" param="paymentTo" min={from} />
      <Button variant="outline" className="h-10" disabled={!from && !to} onClick={() => update({ paymentFrom: null, paymentTo: null, [PAGE_PARAMS.payments]: null })}>
        Clear
      </Button>
    </div>
  );
}

/** The Orders list's stage options. */
const STAGE_OPTIONS: FilterOption[] = [
  { value: "all", label: "All stages" },
  ...STAGES.map((name, index) => ({ value: String(index + 1), label: `${index + 1}. ${name}` })),
];

/** Orders stage filter (?stage=1-6). */
export function OrderStageFilter() {
  const { query, update } = useDetailUrl();
  return (
    <FilterSelect
      label="Stage"
      showLabel
      size="sm"
      value={optionParam(query, "stage", STAGE_OPTIONS)}
      options={STAGE_OPTIONS}
      onValueChange={(next) => update({ stage: next === "all" ? null : next, [PAGE_PARAMS.orders]: null })}
    />
  );
}
