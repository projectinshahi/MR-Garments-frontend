"use client";

import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
  type Table as TanstackTable,
} from "@tanstack/react-table";
import { useEffect } from "react";

import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

declare module "@tanstack/react-table" {
  // Documented exception: interface merging requires TanStack's exact type-parameter names, which are unused here.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Numeric columns are right-aligned in the references. */
    align?: "left" | "right" | "center";
    /** Extra classes for this column's header, body and footer cells. */
    className?: string;
  }
}

// dense rows have no fixed height: 9 px padding around a 16 px line gives 35 px text rows and 39 px rows with a
// 20 px StatusPill, as in the dashboard cards (04).
// short 37: calendar list and roles (20, 49). snug 49: bordered tables inside order-detail cards (08, 12, 13, 14).
// relaxed 61: containers list (24). loose 65: two-line cells on transport, warehouse and users (28, 30, 47).
const ROW_HEIGHT = {
  dense: "",
  short: "h-[37px]",
  compact: "h-[39px]",
  snug: "h-[49px]",
  default: "h-[53px]",
  tall: "h-[58px]",
  relaxed: "h-[61px]",
  loose: "h-[65px]",
} as const;
const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

type DataTablePagination = {
  pageSize: number;
  /** Total records when only the current page is loaded ("Showing 1 to 10 of 50"); enables manual pagination. */
  rowCount?: number;
  /** Noun in "Showing 1 to 10 of 50 orders". */
  itemLabel?: string;
  /** Required with rowCount: called with the next page index. */
  onPageChange?: (pageIndex: number) => void;
  /** The page shown (0-based) when the caller owns it, e.g. from the URL; then only `onPageChange` moves it. */
  pageIndex?: number;
  /** Offers a "Rows per page" select with these sizes (the Suppliers list: 5, 10, 25, 50); the page goes back to 1 on a change. */
  pageSizeOptions?: number[];
  /** Required with pageSizeOptions when the caller owns the page (`pageIndex`): called with the size chosen. */
  onPageSizeChange?: (pageSize: number) => void;
};

/** The big lists' sizes (Receiving, Warehouse, Landed cost): 10 by default. Every row stays loaded; only the screen is paged. */
export const LIST_PAGE_SIZES = [10, 25, 50];

type DataTableProps<TData, TValue> = {
  columns: ColumnDef<TData, TValue>[];
  /** Already searched/filtered by the caller. */
  data: TData[];
  getRowId?: (row: TData) => string;
  /**
   * Row height: dense (dashboard cards: 12 px headers, 13.5 px cells, 35 px rows or 39 px with pills, 6 px outer
   * padding), short 37, compact 39, snug 49 (order-detail tables), default 53 (settings), tall 58 (orders),
   * relaxed 61, loose 65 (two-line cells). The totals row is 49 px whatever the density.
   */
  density?: keyof typeof ROW_HEIGHT;
  /**
   * sm: the header and padding measured in the Wave 1 bordered tables (07–14, 20): 34 px header row with
   * 12.5 px text, 14.5 px cell padding in `card`. Row height still comes from `density`. No effect with `dense`.
   */
  size?: "default" | "sm";
  /**
   * tall: a 38 px header band (39 px from the card's top border to the header rule) with the label in a 38 px line
   * box, as in the list tables 05, 22, 24, 26, 28, 30, 33, 35, 37, 38 and 40–47. Combine with `size="sm"` for its text
   * and padding. No effect with `dense`.
   */
  header?: "default" | "tall";
  /**
   * card: bordered box with a tinted header (list pages). plain: no box, white header (tables inside a SectionCard).
   * embedded: the card's tinted header and padding without the box, for a table inside its own toolbar card (Suppliers).
   */
  variant?: "card" | "plain" | "embedded";
  /** Highlights the row (blue tint and left bar), as on Deposits & Payments and Landed Cost. */
  selectedRowId?: string;
  onRowClick?: (row: TData) => void;
  /** Shown in place of rows when `data` is empty. */
  emptyState?: React.ReactNode;
  /** Omit to show every row (most reference tables are unpaginated). */
  pagination?: DataTablePagination;
  /** Column headers with an accessor become sort toggles (none, ascending, descending), as on the Suppliers list. */
  sortable?: boolean;
  /** tight: 10 px side padding in the cells (16 px at the edges), so eleven columns fit a 1440 px page (Suppliers). */
  padding?: "default" | "tight";
  /**
   * Given the rows of every page in the order the table shows them (after a header sort), after each render: a page's
   * report download then keeps the sort the user chose. null until the table has rendered.
   */
  sortedRows?: { current: TData[] | null };
  className?: string;
};

/**
 * Totals rows come from column `footer` definitions and render under a 2 px navy rule.
 * Column alignment and extra classes come from `meta: { align, className }`.
 */
export function DataTable<TData, TValue>({
  columns,
  data,
  getRowId,
  density = "default",
  size = "default",
  header: headerHeight = "default",
  variant = "card",
  selectedRowId,
  onRowClick,
  emptyState = "No results.",
  pagination,
  sortable = false,
  padding = "default",
  sortedRows,
  className,
}: DataTableProps<TData, TValue>) {
  const manual = pagination?.rowCount !== undefined;
  const table = useReactTable({
    data,
    columns,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    ...(sortable ? { getSortedRowModel: getSortedRowModel() } : { enableSorting: false }),
    ...(pagination
      ? {
          getPaginationRowModel: manual ? undefined : getPaginationRowModel(),
          manualPagination: manual,
          rowCount: pagination.rowCount,
          initialState: { pagination: { pageIndex: 0, pageSize: pagination.pageSize } },
          state: pagination.pageIndex === undefined ? undefined : { pagination: { pageIndex: pagination.pageIndex, pageSize: pagination.pageSize } },
        }
      : {}),
  });
  const rows = table.getRowModel().rows;
  useEffect(() => {
    if (sortedRows) sortedRows.current = table.getPrePaginationRowModel().rows.map((row) => row.original);
  });
  const hasFooter = columns.some((column) => column.footer !== undefined);
  const dense = density === "dense";
  const sm = size === "sm" && !dense;
  // embedded keeps the card's header tint and padding; only the outer box is left to the caller's card.
  const carded = variant === "card" || variant === "embedded";
  const cellPad =
    padding === "tight"
      ? "px-2.5 first:pl-4 last:pr-4"
      : carded
      ? sm
        ? "px-[14.5px] first:pl-[14.5px] last:pr-[14.5px]"
        : "px-5 first:pl-5 last:pr-5"
      : dense
        ? "px-2 first:pl-1.5 last:pr-1.5"
        : "px-2 first:pl-2 last:pr-2";
  const cellText = dense ? "py-[9px] text-[13.5px] leading-4" : "text-sm";

  return (
    <div className={cn(variant === "card" && "overflow-hidden rounded-xl border bg-card", className)}>
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className={cn("border-b hover:bg-transparent", carded && "bg-table-head")}>
              {headerGroup.headers.map((header) => (
                <TableHead
                  key={header.id}
                  aria-sort={header.column.getIsSorted() === "asc" ? "ascending" : header.column.getIsSorted() === "desc" ? "descending" : undefined}
                  className={cn(
                    // dense: the header sits right under a SectionCard title (titleGap="none"), text low in its 36 px.
                    dense ? "h-9 pt-[7px]" : headerHeight === "tall" ? "h-[39px]" : sm ? "h-[34px]" : density === "compact" ? "h-9" : "h-11",
                    dense ? "text-xs" : sm ? "text-[12.5px]" : "text-[13px]",
                    // tall: centring a normal line in the cell sets the label 1 px above every reference; a 38 px line box
                    // matches. After the font size: tailwind-merge drops a leading class that a later font-size class follows.
                    !dense && headerHeight === "tall" && "leading-[38px]",
                    "font-bold text-table-head-foreground",
                    cellPad,
                    ALIGN[header.column.columnDef.meta?.align ?? "left"],
                    header.column.columnDef.meta?.className,
                  )}
                >
                  {header.isPlaceholder ? null : sortable && header.column.getCanSort() ? (
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      <span aria-hidden className={cn("text-[10px]", header.column.getIsSorted() ? "text-primary" : "text-muted-foreground/60")}>
                        {header.column.getIsSorted() === "asc" ? "▲" : header.column.getIsSorted() === "desc" ? "▼" : "⇅"}
                      </span>
                    </button>
                  ) : (
                    flexRender(header.column.columnDef.header, header.getContext())
                  )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.length ? (
            rows.map((row) => (
              <TableRow
                key={row.id}
                data-selected={row.id === selectedRowId || undefined}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                className={cn(
                  ROW_HEIGHT[density],
                  "border-b border-border-subtle hover:bg-transparent data-selected:bg-callout-info data-selected:shadow-[inset_3px_0_0_var(--primary)]",
                  onRowClick && "cursor-pointer",
                )}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={cn(cellText, cellPad, ALIGN[cell.column.columnDef.meta?.align ?? "left"], cell.column.columnDef.meta?.className)}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                {/* On a phone the table scrolls sideways and this cell is as wide as the whole table, so a message
                    centred in it was cut off ("No ord"): there it keeps to the screen's width, stays at the visible
                    left edge and wraps. Wider screens show it as before. */}
                <div data-slot="table-empty" className="whitespace-normal max-md:sticky max-md:left-0 max-md:max-w-[calc(100vw-4rem)]">
                  {emptyState}
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
        {hasFooter ? (
          <TableFooter className="border-t-2 border-navy bg-table-head font-bold">
            {table.getFooterGroups().map((footerGroup) => (
              // Every reference totals row is 48 px from the navy rule to the table's bottom border (07, 13, 26, 28, 30,
              // 37, 38), whatever the body density; a 49 px row renders that inside the collapsed border.
              <TableRow key={footerGroup.id} className="h-[49px] hover:bg-transparent">
                {footerGroup.headers.map((header) => (
                  <TableCell
                    key={header.id}
                    className={cn(cellText, cellPad, ALIGN[header.column.columnDef.meta?.align ?? "left"], header.column.columnDef.meta?.className)}
                  >
                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.footer, header.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableFooter>
        ) : null}
      </Table>
      {pagination && table.getRowCount() > 0 ? <DataTablePager table={table} pagination={pagination} /> : null}
    </div>
  );
}

/**
 * The pager's slots (page indexes, and "…" for a gap): every page up to seven; beyond, the first, the last and the
 * current page with its neighbours, always seven slots so the pager keeps its width while paging (641 orders drew 65
 * buttons over five rows).
 */
export function pagerSlots(pageIndex: number, pageCount: number): (number | "gap-start" | "gap-end")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index);
  const last = pageCount - 1;
  if (pageIndex <= 3) return [0, 1, 2, 3, 4, "gap-end", last];
  if (pageIndex >= last - 3) return [0, "gap-start", last - 4, last - 3, last - 2, last - 1, last];
  return [0, "gap-start", pageIndex - 1, pageIndex, pageIndex + 1, "gap-end", last];
}

function DataTablePager<TData>({ table, pagination }: { table: TanstackTable<TData>; pagination: DataTablePagination }) {
  const total = table.getRowCount();
  const { pageIndex, pageSize } = table.getState().pagination;
  const pageCount = table.getPageCount();
  const from = pageIndex * pageSize + 1;
  const to = Math.min(total, from + pageSize - 1);
  const go = (index: number) => {
    table.setPageIndex(index);
    pagination.onPageChange?.(index);
  };
  const box = "flex size-[30px] items-center justify-center rounded-md border bg-card text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50";

  return (
    <nav aria-label="Table pagination" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-5 py-3.5">
      <p className="text-[13px] text-muted-foreground">
        Showing {from} to {to} of {total}
        {pagination.itemLabel ? ` ${pagination.itemLabel}` : ""}
      </p>
      {/* 6 px apart on a phone, so the seven slots and the arrows fit one row at 390 px. */}
      <div className="flex flex-wrap items-center gap-2 max-sm:gap-1.5">
        {pagination.pageSizeOptions ? (
          // Suppliers reference: "Rows per page: 5" boxed at the far right, after the page buttons.
          <label className="order-last ml-2 flex h-[30px] items-center gap-1.5 rounded-md border bg-card px-2.5 text-[13px] text-muted-foreground">
            Rows per page:
            <select
              value={pageSize}
              onChange={(event) => {
                const size = Number(event.target.value);
                table.setPageSize(size);
                table.setPageIndex(0);
                pagination.onPageSizeChange?.(size);
                pagination.onPageChange?.(0);
              }}
              className="bg-transparent text-sm font-bold text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {pagination.pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <button type="button" className={box} aria-label="Previous page" onClick={() => go(pageIndex - 1)} disabled={!table.getCanPreviousPage()}>
          ‹
        </button>
        {pagerSlots(pageIndex, pageCount).map((index) =>
          typeof index === "string" ? (
            <span key={index} aria-hidden className="w-4 text-center text-sm text-muted-foreground">
              …
            </span>
          ) : (
            <button
              key={index}
              type="button"
              aria-label={`Page ${index + 1}`}
              aria-current={index === pageIndex ? "page" : undefined}
              onClick={() => go(index)}
              className={cn(box, index === pageIndex && "border-primary bg-primary font-bold text-white")}
            >
              {index + 1}
            </button>
          ),
        )}
        <button type="button" className={box} aria-label="Next page" onClick={() => go(pageIndex + 1)} disabled={!table.getCanNextPage()}>
          ›
        </button>
      </div>
    </nav>
  );
}
