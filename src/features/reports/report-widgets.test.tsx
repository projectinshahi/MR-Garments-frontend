import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PaymentsPerSupplierReport } from "@/lib/api/reports-types";

import { SHOWN_POS, SupplierPaymentsTable } from "./report-widgets";

// Payments per supplier: the Orders cell lists the first POs and folds the rest behind See more / See less, in place.

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockClear());

type SupplierRow = PaymentsPerSupplierReport["suppliers"][number];
const row = (supplierId: string, supplier: string, orders: string[]): SupplierRow => ({
  supplierId,
  supplier,
  currency: "CNY",
  held: false,
  orders,
  orderValueCny: 100,
  settledCny: 40,
  outstandingCny: 60,
  creditsCny: 40,
  balanceCny: -60,
  paidInr: 480,
});
const many = Array.from({ length: 8 }, (_, index) => `PO-${2041 + index}`);
const rows = [row("s-1", "Foshan Fabrics", many), row("s-2", "Yiwu Trims Ltd.", ["PO-2060", "PO-2061", "PO-2062"])];
const totals = [{ currency: "CNY" as const, orders: 11, orderValueCny: 200, settledCny: 80, outstandingCny: 120, balanceCny: -120, payableCny: 120, availableCny: 0, paidInr: 960 }];
const ordersCell = (supplier: string) => within(screen.getByRole("link", { name: supplier }).closest("tr")!).getAllByRole("cell")[1]!;

describe("Payments per supplier: Orders cell", () => {
  it(`lists the first ${SHOWN_POS} POs, then See more lists every PO in place and See less folds them back`, async () => {
    const user = userEvent.setup();
    render(<SupplierPaymentsTable rows={rows} totals={totals} query="" />);
    const cell = ordersCell("Foshan Fabrics");
    expect(cell).toHaveTextContent(`${many.slice(0, SHOWN_POS).join(", ")}See more (+5)`);
    expect(within(cell).queryByText(/PO-2044/)).toBeNull();

    const more = within(cell).getByRole("button", { name: "See more (+5)" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById(more.getAttribute("aria-controls")!)).toHaveTextContent(many.slice(0, SHOWN_POS).join(", "));
    await user.click(more);
    expect(cell).toHaveTextContent(`${many.join(", ")}See less`);
    expect(within(cell).getByRole("button", { name: "See less" })).toHaveAttribute("aria-expanded", "true");
    // Each PO is one unbreakable piece, so a narrow column breaks only after a comma, never inside "PO-2048".
    expect([...cell.querySelectorAll(".whitespace-nowrap")].map((element) => element.textContent)).toEqual(many);

    // Keyboard: the same button, Enter.
    within(cell).getByRole("button", { name: "See less" }).focus();
    await user.keyboard("{Enter}");
    expect(within(cell).getByRole("button", { name: "See more (+5)" })).toHaveAttribute("aria-expanded", "false");
    expect(within(cell).queryByText(/PO-2048/)).toBeNull();
    // The row opens the supplier's detail; the button never does.
    expect(push).not.toHaveBeenCalled();
  });

  it(`no button with ${SHOWN_POS} POs or fewer; the footer still counts every open order`, () => {
    render(<SupplierPaymentsTable rows={rows} totals={totals} query="" />);
    expect(ordersCell("Yiwu Trims Ltd.")).toHaveTextContent(/^PO-2060, PO-2061, PO-2062$/);
    expect(within(ordersCell("Yiwu Trims Ltd.")).queryByRole("button")).toBeNull();
    expect(screen.getAllByRole("button", { name: /^See (more|less)/ })).toHaveLength(1);
    expect(screen.getByText("11 open orders")).toBeInTheDocument();
  });
});
