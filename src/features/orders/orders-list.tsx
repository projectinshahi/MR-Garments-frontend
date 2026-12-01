"use client";

import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { useMemo, useState } from "react";

import { useNavigate } from "@/components/layout/navigation-progress";
import { DataTable } from "@/components/shared/data-table";
import { FilterChips, FilterSelect, SearchInput, type FilterOption } from "@/components/shared/filters";
import { orderHref, PoLink } from "@/components/shared/po-link";
import { StageProgress } from "@/components/shared/progress";
import { StatusPill, TermsBadge } from "@/components/shared/status-pill";
import { moneyOrDash } from "@/features/payments/money";
import { formatINR, formatShortDate } from "@/lib/formatters";
import { todayInIndia } from "@/lib/today";
import { STAGES } from "@/types/domain";

import type { OrderRow, OrdersListData } from "./data/queries";
import { DeleteOrderButton, rowActionClass } from "./delete-order";
import { filterOrders, type OrderChip } from "./filter-orders";
import { describeFilters, fetchOrderLines, ordersFile } from "./order-files";
import { isEditableStage } from "./order-permissions";
import { OrderProductsCell, OrderQuantityCell } from "./order-products-cell";
import { stageLabel } from "./order-status";
import { OrdersFrame } from "./orders-frame";

const ALL = "all";
const PAGE_SIZE = 10;

const STAGE_OPTIONS: FilterOption[] = [
  { value: ALL, label: "All stages" },
  ...STAGES.map((_, index) => ({ value: String(index + 1), label: stageLabel(index + 1) })),
];
// The chips without their counts, for the export filters line.
const CHIP_TITLE: Record<OrderChip, string> = { all: "All", late: "Late", dueSoon: "Due soon", shortReceived: "Short received", closed: "Closed" };

// The row opens the order too; the link keeps it keyboard-reachable. Stopping its click avoids a second navigation.
export function PoCell({ order }: { order: OrderRow }) {
  return (
    <span onClick={(event) => event.stopPropagation()}>
      <PoLink po={order.po} linked />
    </span>
  );
}

// Widths from 05_3_Orders_list.jpeg. The reference pads cells 14.4 px; DataTable pads 20 px, so the five left columns
// end up at their content width. Stage (no width) takes the rest, which keeps Status and Paid so far where the reference has them.
const columns: ColumnDef<OrderRow>[] = [
  { accessorKey: "po", header: "PO", meta: { className: "w-[84px]" }, cell: ({ row }) => <PoCell order={row.original} /> },
  // Every product of the order with its own quantity (the first two, then "+N more"); sorts by the first one's name.
  { accessorKey: "item", header: "Item", meta: { className: "w-[190px]" }, cell: ({ row }) => <OrderProductsCell order={row.original} /> },
  { accessorKey: "supplier", header: "Supplier", meta: { className: "w-[180px]" } },
  {
    id: "quantity",
    header: "Quantity",
    meta: { className: "w-[103px]" },
    // The whole order: the total per unit, and how many products when more than one.
    cell: ({ row }) => <OrderQuantityCell order={row.original} />,
  },
  {
    // The order's container terms (backend docs/order-container-terms.md); a dash for an older order not set yet.
    id: "terms",
    header: "Terms",
    meta: { className: "w-[60px]" },
    cell: ({ row }) =>
      row.original.terms ? (
        // Compact, so the column adds little width and the row keeps Paid so far and the actions in view at 1440 px.
        <TermsBadge terms={row.original.terms} className="h-[22px] px-2 text-[12.5px]" />
      ) : (
        <span className="text-muted-foreground" title="Container terms not set yet">
          –<span className="sr-only">Container terms not set yet</span>
        </span>
      ),
  },
  {
    accessorKey: "deliveryDate",
    header: "Delivery date",
    meta: { className: "w-[100px]" },
    cell: ({ row }) => formatShortDate(row.original.deliveryDate),
  },
  { accessorKey: "stage", header: "Stage", cell: ({ row }) => <StageProgress stage={row.original.stage} /> },
  {
    accessorKey: "status",
    header: "Status",
    meta: { className: "w-[147px]" },
    cell: ({ row }) => <StatusPill tone={row.original.tone}>{row.original.status}</StatusPill>,
  },
  {
    accessorKey: "paidInr",
    header: "Paid so far (INR)",
    meta: { align: "right", className: "w-[137px]" },
    // Goods (settled from the supplier account, at each credit's rate) plus sea freight; "–" while held or unknown.
    cell: ({ row }) => moneyOrDash(row.original.paidInr, formatINR),
  },
];

// Not in 05 (owner's request, orders-users sprint): Edit (opens the edit dialog on the order page; none at stage 6)
// and Delete, for those allowed. The column shrinks to its links; Stage gives up the width.
function actionsColumn(canEdit: boolean, canDelete: boolean): ColumnDef<OrderRow> {
  return {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    meta: { className: "w-px whitespace-nowrap" },
    cell: ({ row }) => {
      const order = row.original;
      return (
        // The row opens the order. Stop these clicks, and the confirmation's (React bubbles them out of its portal).
        <span className="flex gap-3" onClick={(event) => event.stopPropagation()}>
          {canEdit && isEditableStage(order.stage) ? (
            <Link href={`${orderHref(order.po)}?edit=1`} aria-label={`Edit ${order.po}`} className={rowActionClass}>
              Edit
            </Link>
          ) : null}
          {canDelete ? <DeleteOrderButton po={order.po} supplier={order.supplier} inList /> : null}
        </span>
      );
    },
  };
}

/**
 * The All orders tab: header and tabs (OrdersFrame), filter row and the orders table. Every order is loaded; filters
 * and pages run on the client. `canEdit` and `canDelete` (D1, decided on the server) add the row actions.
 */
export function OrdersList({ orders, counts, supplierNames, canEdit, canDelete }: OrdersListData & { canEdit: boolean; canDelete: boolean }) {
  const navigate = useNavigate();
  const tableColumns = useMemo(() => (canEdit || canDelete ? [...columns, actionsColumn(canEdit, canDelete)] : columns), [canEdit, canDelete]);
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState(ALL);
  const [supplier, setSupplier] = useState(ALL);
  const [chip, setChip] = useState<OrderChip>("all");

  const chips = [
    { value: "all", label: `All ${counts.all}` },
    { value: "late", label: `Late ${counts.late}`, tone: "danger" },
    { value: "dueSoon", label: `Due soon ${counts.dueSoon}` },
    { value: "shortReceived", label: `Short received ${counts.shortReceived}` },
    { value: "closed", label: "Closed" },
  ] satisfies (FilterOption & { value: OrderChip })[];
  const supplierOptions: FilterOption[] = [{ value: ALL, label: "All suppliers" }, ...supplierNames.map((name) => ({ value: name, label: name }))];

  const filters = {
    query,
    stage: stage === ALL ? null : Number(stage),
    supplier: supplier === ALL ? null : supplier,
    chip,
  };
  const rows = filterOrders(orders, filters);
  // The table's page. A filter change, or new orders from the server, goes back to page 1 as before, but without
  // remounting the table (a remount rebuilt every row on each keystroke).
  const [page, setPage] = useState(0);
  const shown = { filters: JSON.stringify(filters), orders };
  const [seen, setSeen] = useState(shown);
  if (seen.filters !== shown.filters || seen.orders !== orders) {
    setSeen(shown);
    setPage(0);
  }
  const pageIndex = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  // Phase 2 §6: the download holds these rows (every match, not the table's page), built when a format is chosen.
  const file = async () =>
    ordersFile(
      rows,
      describeFilters([
        query.trim() && `Search: "${query.trim()}"`,
        filters.stage !== null && `Stage: ${stageLabel(filters.stage)}`,
        filters.supplier && `Supplier: ${filters.supplier}`,
        chip !== "all" && `Status: ${CHIP_TITLE[chip]}`,
      ]),
      todayInIndia(),
      await fetchOrderLines(),
    );

  return (
    <OrdersFrame canEdit={canEdit} file={file}>
      {/* 16 px between the filter row and the table in the reference (the page gap is 18). */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            label="Search PO, item or supplier"
            placeholder="Search PO, item or supplier"
            value={query}
            onValueChange={setQuery}
            // 290 px as in the reference, shrinking (down to 200 px) before the chips wrap: the shared selects and chips
            // are wider than in the reference.
            className="w-full sm:w-auto sm:max-w-[290px] sm:flex-[1_1_200px]"
          />
          <FilterSelect label="Stage" showLabel size="sm" value={stage} options={STAGE_OPTIONS} onValueChange={setStage} />
          <FilterSelect label="Supplier" showLabel size="sm" value={supplier} options={supplierOptions} onValueChange={setSupplier} />
          <FilterChips
            label="Order status"
            size="sm"
            options={chips}
            value={chip}
            onValueChange={(value) => setChip(chips.find((c) => c.value === value)?.value ?? "all")}
            className="ml-auto"
          />
        </div>
        <DataTable
          columns={tableColumns}
          data={rows}
          getRowId={(order) => order.po}
          density="tall"
          size="sm"
          header="tall"
          onRowClick={(order) => navigate(orderHref(order.po))}
          emptyState={orders.length === 0 ? "No orders yet." : "No orders match these filters."}
          pagination={{ pageSize: PAGE_SIZE, itemLabel: "orders", pageIndex, onPageChange: setPage }}
        />
      </div>
    </OrdersFrame>
  );
}
