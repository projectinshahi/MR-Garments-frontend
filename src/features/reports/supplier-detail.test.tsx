import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { PaymentsPerSupplierReport, SupplierPaymentDetail } from "@/lib/api/reports-types";
import { apiGet } from "@/lib/api/server";
import { formatMoneyList } from "@/lib/formatters";

import { getSupplierPaymentDetail } from "./data/queries";
import { SupplierPaymentsTable } from "./report-widgets";
import {
  DetailUrlProvider,
  OrderStageFilter,
  PaymentDateFilter,
  SupplierDetailUrlProvider,
  SupplierLinesList,
  SupplierOrdersList,
  SupplierPaymentsList,
} from "./supplier-detail-tables";

// RPT-5D on the client: the report's links into the detail, the detail's lists (PO links, currencies, empty states) and
// the controls that write its URL. The server screen itself is covered by the e2e tests.

const nav = vi.hoisted(() => {
  const notFound = () => {
    throw new Error("NEXT_NOT_FOUND");
  };
  return { push: vi.fn(), notFound: vi.fn(notFound) };
});
// useSearchParams and usePathname read jsdom's address bar, as Next keeps them in sync with history.pushState.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push }),
  notFound: nav.notFound,
  useSearchParams: () => new URLSearchParams(window.location.search),
  usePathname: () => window.location.pathname,
}));
vi.mock("@/lib/api/server", () => ({ apiGet: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiClient: { get: vi.fn() } }));

// jsdom cannot follow links; the hrefs are what is checked. Capture phase, so React still sees every click.
document.addEventListener(
  "click",
  (event) => {
    if ((event.target as Element).closest("a")) event.preventDefault();
  },
  true,
);

beforeEach(() => vi.clearAllMocks());

const FOSHAN = "5f0c7a52-8a0e-4c1e-9d3b-2b9c1f7e4a10";
const YIWU = "0b6c2d1e-7f3a-4b5c-8d9e-1a2b3c4d5e6f";
const BASE = `/reports/payments-per-supplier/${FOSHAN}`;

describe("Payments per supplier report: the way into the detail", () => {
  type SupplierRow = PaymentsPerSupplierReport["suppliers"][number];
  const row = (supplierId: string, supplier: string, currency: SupplierRow["currency"], po: string): SupplierRow => ({
    supplierId,
    supplier,
    currency,
    held: false,
    orders: [po],
    orderValueCny: 100,
    settledCny: 40,
    outstandingCny: 60,
    creditsCny: 40,
    balanceCny: -60,
    paidInr: 480,
  });
  const rows = [row(FOSHAN, "Foshan Fabrics", "CNY", "PO-2051"), row(YIWU, "Yiwu Trims Ltd.", "CNY", "PO-2052"), row(FOSHAN, "Foshan Fabrics", "USD", "PO-2053")];
  const totals = [
    { currency: "CNY" as const, orders: 2, orderValueCny: 200, settledCny: 80, outstandingCny: 120, balanceCny: -120, payableCny: 120, availableCny: 0, paidInr: 960 },
    { currency: "USD" as const, orders: 1, orderValueCny: 100, settledCny: 40, outstandingCny: 60, balanceCny: -60, payableCny: 60, availableCny: 0, paidInr: 480 },
  ];

  it("links each supplier name to its own detail, keeping the report's period and supplier filter", () => {
    const query = `?period=2026-10&supplier=${FOSHAN}`;
    render(<SupplierPaymentsTable rows={rows} totals={totals} query={query} />);
    // Both rows of the two-currency supplier open the same detail.
    expect(screen.getAllByRole("link", { name: "Foshan Fabrics" }).map((link) => link.getAttribute("href"))).toEqual([`${BASE}${query}`, `${BASE}${query}`]);
    expect(screen.getByRole("link", { name: "Yiwu Trims Ltd." })).toHaveAttribute("href", `/reports/payments-per-supplier/${YIWU}${query}`);
  });

  it("opens the same detail on a row click, and only once from the name link", async () => {
    const user = userEvent.setup();
    render(<SupplierPaymentsTable rows={rows} totals={totals} query="" />);
    expect(screen.getByRole("link", { name: "Yiwu Trims Ltd." })).toHaveAttribute("href", `/reports/payments-per-supplier/${YIWU}`);
    for (const po of ["PO-2051", "PO-2053", "PO-2052"]) await user.click(screen.getByText(po));
    expect(nav.push.mock.calls).toEqual([[BASE], [BASE], [`/reports/payments-per-supplier/${YIWU}`]]);
    nav.push.mockClear();
    await user.click(screen.getAllByRole("link", { name: "Foshan Fabrics" })[0]!);
    expect(nav.push).not.toHaveBeenCalled(); // the link navigates; the row's own push is stopped
  });
});

type Detail = SupplierPaymentDetail;
type Payment = Detail["payments"]["rows"][number];
type Order = Detail["orders"]["rows"][number];
type Line = Detail["lines"]["rows"][number];

const page = <T,>(rows: T[], total = rows.length, number = 1) => ({ rows, total, page: number, pageSize: 10 as const });
const payment = (id: string, more: Partial<Payment> = {}): Payment => ({
  id,
  orderId: "o-1",
  po: "PO-2051",
  supplierId: FOSHAN,
  supplier: "Foshan Fabrics",
  currency: "CNY",
  kind: "Deposit",
  payee: "Foshan Fabrics",
  payeeRole: "supplier",
  status: "paid",
  paidOn: "2026-10-01",
  dueDate: null,
  amountCny: 1000,
  rateInr: 12,
  amountInr: 12000,
  mode: "Bank",
  reference: "",
  notes: "",
  recordedAt: "2026-10-01T05:00:00.000Z",
  voided: false,
  voidedAt: null,
  voidedBy: null,
  voidReason: "",
  held: false,
  ...more,
});
const order = (po: string, more: Partial<Order> = {}): Order => ({
  id: `id-${po}`,
  po,
  orderDate: "2026-10-01",
  deliveryDate: "2026-11-15",
  stage: 1,
  currency: "CNY",
  quantities: [{ unit: "pcs", quantity: 100 }],
  quantity: 100,
  received: 0,
  unit: "pcs",
  orderValueCny: 1000,
  held: false,
  settledCny: 400,
  outstandingCny: 600,
  paymentStatus: "partly",
  settledInr: 4800,
  ...more,
});
const line = (orderLineId: string, more: Partial<Line> = {}): Line => ({
  orderLineId,
  orderId: "o-1",
  po: "PO-2051",
  itemId: "i-1",
  item: "Track pants",
  unit: "pcs",
  quantity: 100,
  rateCny: 2.5,
  received: 100,
  amountCny: 250,
  poAmountCny: 250,
  currency: "CNY",
  ...more,
});
const uuid = (n: number) => `${String(n).padStart(8, "0")}-1111-4111-8111-111111111111`;

function renderIn(ui: React.ReactNode, search = "") {
  return render(
    <DetailUrlProvider base={BASE} search={search}>
      {ui}
    </DetailUrlProvider>,
  );
}
/** router.push's arguments for the detail URL with `query`: the scroll position is kept. */
const pushedTo = (query: string) => [query ? `${BASE}?${query}` : BASE, { scroll: false }] as const;
const rowOf = (text: string) => screen.getByText(text).closest("tr")!;

describe("Supplier detail lists: PO links", () => {
  const lists = {
    payments: (linkPos: boolean) => <SupplierPaymentsList list={page([payment(uuid(1))])} linkPos={linkPos} empty="" />,
    orders: (linkPos: boolean) => <SupplierOrdersList list={page([order("PO-2051")])} linkPos={linkPos} today="2026-10-15" empty="" />,
    lines: (linkPos: boolean) => <SupplierLinesList list={page([line("l-1")])} linkPos={linkPos} empty="" />,
  };

  it.each(Object.entries(lists))("%s: the PO opens /orders/<po> for users who may open orders, plain text otherwise", (_, list) => {
    const { unmount } = renderIn(list(true));
    expect(screen.getByRole("link", { name: "PO-2051" })).toHaveAttribute("href", "/orders/PO-2051");
    unmount();
    renderIn(list(false));
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("PO-2051")).toBeInTheDocument();
  });

  it("orders: the row opens the order when linked, the PO link does not navigate twice, and an unlinked row does nothing", async () => {
    const user = userEvent.setup();
    const list = page([order("PO-2051"), order("PO-2052", { orderDate: "2026-09-20" })]);
    const { unmount } = renderIn(<SupplierOrdersList list={list} linkPos today="2026-10-15" empty="" />);
    await user.click(within(rowOf("PO-2052")).getByText("20 Sep 2026"));
    expect(nav.push).toHaveBeenCalledWith("/orders/PO-2052");
    nav.push.mockClear();
    await user.click(screen.getByRole("link", { name: "PO-2051" }));
    expect(nav.push).not.toHaveBeenCalled();
    unmount();

    renderIn(<SupplierOrdersList list={list} linkPos={false} today="2026-10-15" empty="" />);
    await user.click(within(rowOf("PO-2052")).getByText("20 Sep 2026"));
    expect(nav.push).not.toHaveBeenCalled();
  });
});

describe("Supplier detail lists: every amount in its own currency", () => {
  it("payments: amount with the order's symbol, INR at the payment's rate, none while due; the reference is the id's start", () => {
    renderIn(
      <SupplierPaymentsList
        list={page([
          payment(uuid(1)),
          payment(uuid(2), { currency: "USD", amountCny: 50, rateInr: 88, amountInr: 4400, mode: "Wire" }),
          payment(uuid(3), { currency: "INR", amountCny: 1500, rateInr: 1, amountInr: 1500 }),
          payment(uuid(4), { currency: "USD", status: "due", paidOn: null, dueDate: "2026-11-05", amountCny: 30, rateInr: null, amountInr: null, mode: null }),
          // An orderless supplier payment (the unified Record payment) has no PO; a voided one is flagged.
          payment(uuid(5), { orderId: null, po: null, kind: "Payment", amountCny: 2000, amountInr: 24000 }),
          payment(uuid(6), { voided: true, voidReason: "Duplicate" }),
        ])}
        linkPos={false}
        empty=""
      />,
    );
    const cells = (n: number) => {
      const reference = screen.getByTitle(uuid(n));
      expect(reference).toHaveTextContent(uuid(n).slice(0, 8));
      return within(reference.closest("tr")!).getAllByRole("cell").map((cell) => cell.textContent);
    };
    // Reference, Date, PO, Type, Method, Currency, Amount, INR, Status
    expect(cells(1)).toEqual(["00000001", "1 Oct 2026", "PO-2051", "Deposit (legacy)", "Bank", "CNY", "¥1,000", "₹12,000", "Paid"]);
    expect(cells(2)).toEqual(["00000002", "1 Oct 2026", "PO-2051", "Deposit (legacy)", "Wire", "USD", "$50", "₹4,400", "Paid"]);
    expect(cells(3)).toEqual(["00000003", "1 Oct 2026", "PO-2051", "Deposit (legacy)", "Bank", "INR", "₹1,500", "₹1,500", "Paid"]);
    expect(cells(4)).toEqual(["00000004", "due 5 Nov 2026", "PO-2051", "Deposit (legacy)", "–", "USD", "$30", "–", "Due 5 Nov"]);
    expect(cells(5)).toEqual(["00000005", "1 Oct 2026", "–", "Supplier payment", "Bank", "CNY", "¥2,000", "₹24,000", "Paid"]);
    expect(cells(6).at(-1)).toBe("Voided");
  });

  it("orders: value, settled and outstanding (the ledger's FIFO projection) in the order's currency; pcs and m never added", () => {
    renderIn(
      <SupplierOrdersList
        list={page([
          order("PO-2051", { quantities: [{ unit: "pcs", quantity: 100 }, { unit: "m", quantity: 200 }], orderValueCny: 1850, settledCny: 1500, outstandingCny: 350 }),
          order("PO-2052", { currency: "USD", orderValueCny: 200, settledCny: 50, outstandingCny: 150 }),
          order("PO-2053", { currency: "INR", orderValueCny: 1500, settledCny: 1500, outstandingCny: 0, paymentStatus: "paid" }),
          // A held account (pending review) has no figures.
          order("PO-2054", { orderValueCny: 120, held: true, settledCny: null, outstandingCny: null, paymentStatus: null, settledInr: null }),
        ])}
        linkPos={false}
        today="2026-10-15"
        empty=""
      />,
    );
    const money = (po: string) => within(rowOf(po)).getAllByRole("cell").slice(3, 8).map((cell) => cell.textContent);
    expect(money("PO-2051")).toEqual(["100 pcs · 200 m", "¥1,850", "¥1,500", "¥350", "Partly paid"]);
    expect(money("PO-2052")).toEqual(["100 pcs", "$200", "$50", "$150", "Partly paid"]);
    expect(money("PO-2053")).toEqual(["100 pcs", "₹1,500", "₹1,500", "₹0", "Paid"]);
    expect(money("PO-2054")).toEqual(["100 pcs", "¥120", "–", "–", "Pending review"]);
  });

  it("products: one row per order line, ordered and received apart, total = received x rate in the order's currency", () => {
    renderIn(
      <SupplierLinesList
        list={page([
          line("l-1", { po: "PO-2052", quantity: 20, rateCny: 3, received: 12, amountCny: 36, poAmountCny: 60 }),
          line("l-2"),
          line("l-3", { po: "PO-2053", item: "Denim jeans", currency: "USD", quantity: 7, rateCny: 17.8575, received: 7, amountCny: 125, poAmountCny: 125 }),
          line("l-4", { po: "PO-2054", item: "Cotton fabric", unit: "m", currency: "INR", quantity: 200, rateCny: 8, received: 200, amountCny: 1600, poAmountCny: 1600 }),
        ])}
        linkPos={false}
        empty=""
      />,
    );
    const rows = screen.getAllByRole("row").slice(1);
    // Product, PO, Ordered, Received, Unit rate, Total (received), Currency
    expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent))).toEqual([
      ["Track pants", "PO-2052", "20 pcs", "12 pcs", "¥3.00", "¥36", "CNY"],
      ["Track pants", "PO-2051", "100 pcs", "100 pcs", "¥2.50", "¥250", "CNY"],
      ["Denim jeans", "PO-2053", "7 pcs", "7 pcs", "$17.86", "$125", "USD"],
      ["Cotton fabric", "PO-2054", "200 m", "200 m", "₹8.00", "₹1,600", "INR"],
    ]);
  });

  it("KPI tiles: one amount per currency from byCurrency, never added; nothing yet shows the supplier's currency", () => {
    const byCurrency = [
      { currency: "CNY" as const, amount: 2090 },
      { currency: "USD" as const, amount: 131.98 },
      { currency: "INR" as const, amount: -30 },
    ];
    expect(formatMoneyList(byCurrency, {}, "USD")).toBe("¥2,090 · $132 · −₹30");
    expect(formatMoneyList([], {}, "USD")).toBe("$0");
  });
});

describe("Supplier detail lists: paging and empty states", () => {
  // Each list on page `at` of 17 rows: 10 on page 1, 7 on page 2.
  const ten = Array.from({ length: 10 }, (_, index) => uuid(index + 1));
  const pageOf = <T,>(rows: T[], at: number) => page(at === 1 ? rows : rows.slice(0, 7), 17, at);
  const lists = {
    payments: (at: number) => <SupplierPaymentsList list={pageOf(ten.map((id) => payment(id)), at)} linkPos={false} empty="" />,
    orders: (at: number) => <SupplierOrdersList list={pageOf(ten.map((po) => order(po)), at)} linkPos={false} today="2026-10-15" empty="" />,
    "order lines": (at: number) => <SupplierLinesList list={pageOf(ten.map((id) => line(id)), at)} linkPos={false} empty="" />,
  };

  it.each([
    ["payments", "paymentsPage"],
    ["orders", "ordersPage"],
    ["order lines", "linesPage"],
  ] as const)("%s: the pager shows the URL's page and writes ?%s, keeping every other parameter", async (label, param) => {
    const user = userEvent.setup();
    const search = "period=2026-10&supplier=x&stage=2";
    const first = renderIn(lists[label](1), search);
    expect(screen.getByText(`Showing 1 to 10 of 17 ${label}`)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(nav.push).toHaveBeenLastCalledWith(...pushedTo(`${search}&${param}=2`));
    first.unmount();

    renderIn(lists[label](2), `${search}&${param}=2`);
    expect(screen.getByText(`Showing 11 to 17 of 17 ${label}`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Page 1" }));
    expect(nav.push).toHaveBeenLastCalledWith(...pushedTo(search));
  });

  it("no records at all, or none for these filters: the section's own empty text, and no pager", () => {
    const { unmount } = renderIn(<SupplierPaymentsList list={page([])} linkPos={false} empty="No payments yet." />);
    expect(screen.getByText("No payments yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Table pagination" })).toBeNull();
    unmount();
    renderIn(<SupplierOrdersList list={page([])} linkPos today="2026-10-15" empty="No orders at this stage." />, "stage=6");
    expect(screen.getByText("No orders at this stage.")).toBeInTheDocument();
  });

  it("a page past the end says so and goes back to page 1 of that list only", async () => {
    renderIn(<SupplierLinesList list={page([], 14, 3)} linkPos={false} empty="No order lines yet." />, "period=2026-10&linesPage=3&paymentsPage=2");
    expect(screen.getByText("No order lines on page 3.")).toBeInTheDocument();
    expect(screen.queryByText("No order lines yet.")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Go to page 1" }));
    expect(nav.push).toHaveBeenCalledWith(...pushedTo("period=2026-10&paymentsPage=2"));
  });
});

describe("Supplier detail filters", () => {
  it("payment dates: each complete date writes the URL and resets the payments page; Clear removes both", async () => {
    renderIn(<PaymentDateFilter />, "period=2026-10&paymentsPage=3&ordersPage=2");
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-10-05" } });
    expect(nav.push).toHaveBeenLastCalledWith(...pushedTo("period=2026-10&ordersPage=2&paymentFrom=2026-10-05"));
    // The second change builds on the first while the page reloads.
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-10-20" } });
    expect(nav.push).toHaveBeenLastCalledWith(...pushedTo("period=2026-10&ordersPage=2&paymentFrom=2026-10-05&paymentTo=2026-10-20"));
    expect(screen.getByLabelText("To")).toHaveAttribute("min", "2026-10-05");
    expect(screen.getByLabelText("From")).toHaveAttribute("max", "2026-10-20");
    await userEvent.setup().click(screen.getByRole("button", { name: "Clear" }));
    expect(nav.push).toHaveBeenLastCalledWith(...pushedTo("period=2026-10&ordersPage=2"));
  });

  it("payment dates: a year still being typed waits; emptying a field removes it", () => {
    renderIn(<PaymentDateFilter />, "paymentFrom=2026-10-05&paymentTo=2026-10-20");
    expect(screen.getByLabelText("From")).toHaveValue("2026-10-05");
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "0002-10-20" } });
    expect(nav.push).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "" } });
    expect(nav.push).toHaveBeenLastCalledWith(...pushedTo("paymentTo=2026-10-20"));
  });

  it("stage: picking one writes ?stage and resets the orders page only; All stages removes it", async () => {
    const user = userEvent.setup();
    const { unmount } = renderIn(<OrderStageFilter />, "period=2026-10&ordersPage=2&paymentsPage=2");
    await user.click(screen.getByRole("button", { name: "Stage: All stages" }));
    await user.click(screen.getByRole("menuitemradio", { name: "3. Container loading" }));
    expect(nav.push).toHaveBeenLastCalledWith(...pushedTo("period=2026-10&paymentsPage=2&stage=3"));
    unmount();

    renderIn(<OrderStageFilter />, "stage=3&ordersPage=2");
    await user.click(screen.getByRole("button", { name: "Stage: 3. Container loading" }));
    await user.click(screen.getByRole("menuitemradio", { name: "All stages" }));
    expect(nav.push).toHaveBeenLastCalledWith(...pushedTo(""));
  });

  it("stage: an unknown stage in the URL shows All stages", () => {
    renderIn(<OrderStageFilter />, "stage=9");
    expect(screen.getByRole("button", { name: "Stage: All stages" })).toBeInTheDocument();
  });
});

describe("Supplier detail (RPT-5D) lists loaded in the browser", () => {
  const get = vi.mocked(apiClient.get);
  const pushState = vi.spyOn(window.history, "pushState");
  const API = `/reports/payments-per-supplier/${FOSHAN}`;
  const server = page([order("PO-2061")], 12, 1);
  const detail = (rows: Order[], at: number) => ({ payments: page([]), orders: page(rows, 12, at), lines: page([]) }) as unknown as Detail;
  const ui = (search: string) => (
    <SupplierDetailUrlProvider base={BASE} search={search} supplierId={FOSHAN}>
      <SupplierOrdersList list={server} linkPos={false} today="2026-10-15" empty="No orders yet." />
    </SupplierDetailUrlProvider>
  );
  beforeEach(() => {
    pushState.mockClear();
    window.history.replaceState(null, "", `${BASE}?period=2026-10`);
  });

  it("a page click only changes the URL; the browser loads RPT-5D for it (strict query) and shows that page, the server is not asked again", async () => {
    let answer!: (value: Detail) => void;
    get.mockReturnValueOnce(new Promise<Detail>((resolve) => (answer = resolve)));
    const { rerender } = render(ui("period=2026-10"));
    await userEvent.setup().click(screen.getByRole("button", { name: "Page 2" }));
    expect(pushState).toHaveBeenLastCalledWith(null, "", `${BASE}?period=2026-10&ordersPage=2`);
    expect(nav.push).not.toHaveBeenCalled();
    rerender(ui("period=2026-10")); // Next's useSearchParams follows the pushed URL
    expect(get).toHaveBeenCalledWith(`${API}?from=2026-10-01&to=2026-10-31&ordersPage=2`);
    // Until it arrives, the page shown stays.
    expect(screen.getByText("PO-2061")).toBeInTheDocument();
    await act(async () => answer(detail([order("PO-2071")], 2)));
    expect(screen.getByText("PO-2071")).toBeInTheDocument();
    expect(screen.getByText("Showing 11 to 12 of 12 orders")).toBeInTheDocument();
  });

  it("Back to the server's URL shows the server's page without a load; a new server page replaces what was loaded", async () => {
    get.mockResolvedValueOnce(detail([order("PO-2071")], 2));
    window.history.replaceState(null, "", `${BASE}?period=2026-10&ordersPage=2`);
    const { rerender } = render(ui("period=2026-10"));
    expect(await screen.findByText("PO-2071")).toBeInTheDocument();
    window.history.replaceState(null, "", `${BASE}?period=2026-10`); // Back
    rerender(ui("period=2026-10"));
    expect(screen.getByText("PO-2061")).toBeInTheDocument();
    expect(get).toHaveBeenCalledOnce();
    // The server rendered the page again for page 2 (a refresh): its lists win, nothing is loaded.
    window.history.replaceState(null, "", `${BASE}?period=2026-10&ordersPage=2`);
    rerender(ui("period=2026-10&ordersPage=2"));
    expect(screen.getByText("PO-2061")).toBeInTheDocument();
    expect(get).toHaveBeenCalledOnce();
  });

  it("loads nothing while another page's URL is showing (kept mounted by Activity), and keeps the lists when a load fails", async () => {
    window.history.replaceState(null, "", "/orders?ordersPage=3");
    const { rerender } = render(ui("period=2026-10"));
    expect(get).not.toHaveBeenCalled();
    expect(screen.getByText("PO-2061")).toBeInTheDocument();
    get.mockRejectedValueOnce(new ApiError(500, "unexpected", "Something went wrong."));
    window.history.replaceState(null, "", `${BASE}?period=2026-10&ordersPage=2`);
    rerender(ui("period=2026-10"));
    await act(async () => {});
    expect(get).toHaveBeenCalledOnce();
    expect(screen.getByText("PO-2061")).toBeInTheDocument();
    // The address bar goes back to the query on screen, so the URL and the pager agree with the table.
    expect(window.location.search).toBe("?period=2026-10");
  });

  it("an address with the supplier's id in capitals still loads its pages (the path is compared in any case)", async () => {
    get.mockResolvedValueOnce(detail([order("PO-2071")], 2));
    window.history.replaceState(null, "", `${BASE.replace(FOSHAN, FOSHAN.toUpperCase())}?period=2026-10&ordersPage=2`);
    render(ui("period=2026-10"));
    expect(await screen.findByText("PO-2071")).toBeInTheDocument();
    expect(get).toHaveBeenCalledOnce();
  });

  it("a filter builds on the address bar (a second change before a redraw keeps the first) and goes back to page 1", async () => {
    window.history.replaceState(null, "", `${BASE}?period=2026-10&paymentsPage=2`);
    render(
      <SupplierDetailUrlProvider base={BASE} search="period=2026-10&paymentsPage=2" supplierId={FOSHAN}>
        <PaymentDateFilter />
      </SupplierDetailUrlProvider>,
    );
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-10-05" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-10-20" } });
    expect(pushState).toHaveBeenLastCalledWith(null, "", `${BASE}?period=2026-10&paymentFrom=2026-10-05&paymentTo=2026-10-20`);
  });
});

describe("getSupplierPaymentDetail", () => {
  const get = vi.mocked(apiGet);
  const data = { supplier: { id: FOSHAN } } as Detail;

  it("asks the API for this supplier with the strict query, and keeps the report's filters for the way back", async () => {
    get.mockResolvedValue(data);
    const search = { period: "2026-10", supplier: FOSHAN, paymentsPage: "2", stage: "x" };
    const page = await getSupplierPaymentDetail(FOSHAN, search);
    expect(get).toHaveBeenCalledWith(`/reports/payments-per-supplier/${FOSHAN}?from=2026-10-01&to=2026-10-31&paymentsPage=2`);
    expect(page).toMatchObject({ data, query: `?period=2026-10&supplier=${FOSHAN}`, search: `period=2026-10&supplier=${FOSHAN}&paymentsPage=2&stage=x` });
    await getSupplierPaymentDetail("../users?x=1", {});
    expect(get).toHaveBeenLastCalledWith("/reports/payments-per-supplier/..%2Fusers%3Fx%3D1");
  });

  it("an unknown supplier (404) is the not-found page; other errors go to the error page", async () => {
    get.mockRejectedValueOnce(new ApiError(404, "not_found", "Supplier not found."));
    await expect(getSupplierPaymentDetail(FOSHAN, {})).rejects.toThrow("NEXT_NOT_FOUND");
    expect(nav.notFound).toHaveBeenCalledOnce();
    const forbidden = new ApiError(403, "forbidden", "You don't have access to do that.");
    get.mockRejectedValueOnce(forbidden);
    await expect(getSupplierPaymentDetail(FOSHAN, {})).rejects.toBe(forbidden);
    expect(nav.notFound).toHaveBeenCalledOnce();
  });
});
