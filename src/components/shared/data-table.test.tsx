import type { ColumnDef } from "@tanstack/react-table";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DataTable, pagerSlots } from "@/components/shared/data-table";

type Row = { id: string; name: string; qty: number };

const rows: Row[] = ["Delta", "Alpha", "Charlie", "Bravo"].map((name, i) => ({ id: String(i), name, qty: (i + 1) * 10 }));

const columns: ColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name", footer: "Total" },
  { accessorKey: "qty", header: "Qty", meta: { align: "right" }, footer: () => rows.reduce((s, r) => s + r.qty, 0) },
];

const bodyNames = () =>
  within(screen.getAllByRole("rowgroup")[1]!)
    .getAllByRole("row")
    .map((row) => within(row).getAllByRole("cell")[0]!.textContent);

describe("DataTable", () => {
  it("shows every row and a totals footer when unpaginated", () => {
    render(<DataTable columns={columns} data={rows} />);
    expect(bodyNames()).toEqual(["Delta", "Alpha", "Charlie", "Bravo"]);
    const footer = screen.getAllByRole("rowgroup")[2]!;
    expect(within(footer).getByText("Total")).toBeInTheDocument();
    expect(within(footer).getByText("100")).toHaveClass("text-right");
    expect(screen.queryByRole("navigation", { name: "Table pagination" })).not.toBeInTheDocument();
  });

  it("paginates client-side with numbered pages", async () => {
    render(<DataTable columns={columns} data={rows} pagination={{ pageSize: 2, itemLabel: "items" }} />);
    expect(screen.getByText("Showing 1 to 2 of 4 items")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Page 2" }));
    expect(bodyNames()).toEqual(["Charlie", "Bravo"]);
    expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("supports manual pagination when only the current page is loaded", async () => {
    const onPageChange = vi.fn();
    render(<DataTable columns={columns} data={rows.slice(0, 2)} pagination={{ pageSize: 2, rowCount: 50, onPageChange }} />);
    expect(screen.getByText("Showing 1 to 2 of 50")).toBeInTheDocument();
    // 25 pages: 1-5, a gap, 25.
    expect(screen.getAllByRole("button", { name: /^Page / }).map((button) => button.textContent)).toEqual(["1", "2", "3", "4", "5", "25"]);
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it("draws a compact pager: first, last, the current page and its neighbours, a gap mark for the rest", async () => {
    const many = Array.from({ length: 641 }, (_, i) => ({ id: String(i), name: `Row ${i + 1}`, qty: i }));
    render(<DataTable columns={columns} data={many} pagination={{ pageSize: 10, itemLabel: "orders" }} />);
    const pages = () => screen.getAllByRole("button", { name: /^Page / }).map((button) => button.textContent);
    expect(pages()).toEqual(["1", "2", "3", "4", "5", "65"]);
    await userEvent.click(screen.getByRole("button", { name: "Page 5" }));
    expect(pages()).toEqual(["1", "4", "5", "6", "65"]);
    // The clicked button stays where it was, focused, so the keyboard keeps its place.
    expect(screen.getByRole("button", { name: "Page 5" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Page 5" })).toHaveAttribute("aria-current", "page");
    await userEvent.click(screen.getByRole("button", { name: "Page 65" }));
    expect(pages()).toEqual(["1", "61", "62", "63", "64", "65"]);
    expect(screen.getByText("Showing 641 to 641 of 641 orders")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it.each([
    [0, 5, [0, 1, 2, 3, 4]],
    [0, 7, [0, 1, 2, 3, 4, 5, 6]],
    [3, 8, [0, 1, 2, 3, 4, "gap-end", 7]],
    [4, 8, [0, "gap-start", 3, 4, 5, 6, 7]],
    [4, 9, [0, "gap-start", 3, 4, 5, "gap-end", 8]],
    [63, 65, [0, "gap-start", 60, 61, 62, 63, 64]],
  ] as const)("pagerSlots(%i, %i) keeps seven slots with the current page and its neighbours", (index, count, slots) => {
    expect(pagerSlots(index, count)).toEqual(slots);
  });

  it("shows the caller's page (pageIndex), which only moves when the caller passes the next one", async () => {
    const onPageChange = vi.fn();
    const pagination = { pageSize: 2, rowCount: 5, onPageChange, itemLabel: "items" };
    const { rerender } = render(<DataTable columns={columns} data={rows.slice(2, 4)} pagination={{ ...pagination, pageIndex: 1 }} />);
    expect(screen.getByText("Showing 3 to 4 of 5 items")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    await userEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
    expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    rerender(<DataTable columns={columns} data={rows.slice(0, 1)} pagination={{ ...pagination, pageIndex: 2 }} />);
    expect(screen.getByText("Showing 5 to 5 of 5 items")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("with the page owned by the caller, Rows per page reports the size and page 1; the caller's size is drawn", async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ id: String(i), name: `Row ${i + 1}`, qty: i }));
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();
    const pagination = { itemLabel: "receipts", pageSizeOptions: [10, 25, 50], onPageChange, onPageSizeChange };
    const { rerender } = render(<DataTable columns={columns} data={many} pagination={{ ...pagination, pageSize: 10, pageIndex: 2 }} />);
    expect(screen.getByText("Showing 21 to 30 of 60 receipts")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Rows per page/ }), "25");
    expect(onPageSizeChange).toHaveBeenCalledWith(25);
    expect(onPageChange).toHaveBeenLastCalledWith(0);
    rerender(<DataTable columns={columns} data={many} pagination={{ ...pagination, pageSize: 25, pageIndex: 0 }} />);
    expect(screen.getByText("Showing 1 to 25 of 60 receipts")).toBeInTheDocument();
    expect(bodyNames()).toHaveLength(25);
    // The footer totals come from the column definitions (every row), not the page.
    expect(within(screen.getAllByRole("rowgroup")[2]!).getByText("100")).toBeInTheDocument();
  });

  it("marks the selected row and reports row clicks", async () => {
    const onRowClick = vi.fn();
    render(<DataTable columns={columns} data={rows} getRowId={(r) => r.id} selectedRowId="2" onRowClick={onRowClick} />);
    const selected = screen.getByText("Charlie").closest("tr")!;
    expect(selected).toHaveAttribute("data-selected", "true");
    await userEvent.click(selected);
    expect(onRowClick).toHaveBeenCalledWith(rows[2]);
  });

  it.each([
    ["short", "h-[37px]"],
    ["default", "h-[53px]"],
    ["compact", "h-[39px]"],
    ["tall", "h-[58px]"],
    ["relaxed", "h-[61px]"],
    ["loose", "h-[65px]"],
  ] as const)("keeps %s rows at their fixed height with 13 px headers and 14 px cells", (density, height) => {
    render(<DataTable columns={columns} data={rows} density={density} variant="plain" />);
    expect(screen.getByText("Alpha").closest("tr")).toHaveClass(height);
    expect(screen.getByText("Alpha")).toHaveClass("text-sm", "first:pl-2");
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveClass("text-[13px]");
  });

  it("keeps the 44 px header, 13 px header text and 20 px card padding unless size is sm", () => {
    const { rerender } = render(<DataTable columns={columns} data={rows} />);
    const head = () => screen.getByRole("columnheader", { name: "Name" });
    expect(head()).toHaveClass("h-11", "text-[13px]", "px-5", "first:pl-5");
    rerender(<DataTable columns={columns} data={rows} size="sm" density="snug" />);
    expect(head()).toHaveClass("h-[34px]", "text-[12.5px]", "px-[14.5px]", "first:pl-[14.5px]");
    expect(head()).not.toHaveClass("h-11", "leading-[38px]");
    expect(screen.getByText("Alpha").closest("tr")).toHaveClass("h-[49px]");
    expect(screen.getByText("Alpha")).toHaveClass("text-sm", "px-[14.5px]");
  });

  it("draws a 39 px header with the label in a 38 px line box with header='tall', keeping the sm text and padding", () => {
    render(<DataTable columns={columns} data={rows} size="sm" header="tall" />);
    const head = screen.getByRole("columnheader", { name: "Name" });
    expect(head).toHaveClass("h-[39px]", "leading-[38px]", "text-[12.5px]", "px-[14.5px]");
    expect(head).not.toHaveClass("h-[34px]");
  });

  it("gives the totals row its own 49 px height whatever the body density", () => {
    const { rerender } = render(<DataTable columns={columns} data={rows} density="loose" />);
    const footerRow = () => within(screen.getAllByRole("rowgroup")[2]!).getByRole("row");
    expect(footerRow()).toHaveClass("h-[49px]");
    expect(footerRow()).not.toHaveClass("h-[65px]");
    rerender(<DataTable columns={columns} data={rows} density="default" />);
    expect(footerRow()).toHaveClass("h-[49px]");
    expect(footerRow()).not.toHaveClass("h-[53px]");
  });

  it("sizes dense rows by padding, with 12 px headers, 13.5 px cells and 6 px outer padding", () => {
    render(<DataTable columns={columns} data={rows} density="dense" variant="plain" />);
    const cell = screen.getByText("Alpha");
    expect(cell).toHaveClass("py-[9px]", "text-[13.5px]", "leading-4", "first:pl-1.5", "last:pr-1.5");
    expect(cell.closest("tr")?.className).not.toMatch(/\bh-\[/);
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveClass("text-xs", "h-9", "pt-[7px]");
  });

  it("shows the empty state", () => {
    render(<DataTable columns={columns.map((c) => ({ ...c, footer: undefined }))} data={[]} emptyState="Nothing found" />);
    expect(screen.getByText("Nothing found")).toBeInTheDocument();
    // On a phone the message keeps to the screen and the visible left edge of the sideways-scrolling table (it was cut
    // off, centred across the whole table), and wraps; wider screens are unchanged.
    expect(screen.getByText("Nothing found")).toHaveClass("max-md:sticky", "max-md:left-0", "max-md:max-w-[calc(100vw-4rem)]", "whitespace-normal");
  });
});
