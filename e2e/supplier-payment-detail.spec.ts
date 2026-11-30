import type { Page } from "@playwright/test";

import type { Currency } from "../src/types/domain";
import { addDays, type Api, type CreatedOrder, expect, field, kpi, kv, longDate, shortDate, test, today } from "./live-api";
import { PROCUREMENT_STATE } from "./sessions";

// RPT-5D: Reports › Payments per supplier › one supplier (docs/supplier-payment-detail-contract.md), against the live
// API. Each test makes its own supplier through the API (a new name, so the shared test database's other orders never
// show up here), with a CNY and a USD order, twelve payments to the supplier's account (two pages; the unified ledger
// settles the orders from them, oldest first, per currency), an agent payment and another supplier's order that must
// stay out. Role/label locators: visited routes stay in the DOM hidden by <Activity>.

test.use({ viewport: { width: 1440, height: 900 } });

const REPORT = "/reports/payments-per-supplier";
const tag = () => String(Date.now()).slice(-7);

/** The visible card (SectionCard) titled `title`. */
const card = (page: Page, title: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }), visible: true });
const kpiTexts = (page: Page, label: string) => kpi(page, label).getByRole("paragraph");

/** "1 Nov – 30 Nov 2026": the period pill for the month of `day`. */
function periodPill(day: string) {
  const [year, month] = day.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return `${shortDate(`${day.slice(0, 7)}-01`)} – ${longDate(last)}`;
}

async function newSupplier(api: Api, body: Record<string, string>) {
  const response = await api.post("/suppliers", body);
  expect(response.status(), await response.text()).toBe(201);
  return ((await response.json()) as { supplier: { id: string; name: string } }).supplier;
}

type Line = { item: string; quantity: number; rateCny: number };

/** The supplier's currency (docs/supplier-currency.md): an order is in it, so a supplier paid in two currencies over time is switched between orders. */
async function setCurrency(api: Api, supplierId: string, currency: Currency) {
  const response = await api.request.patch(`/api/v1/suppliers/${supplierId}`, { data: currency === "INR" ? { currency } : { currency, exchangeRate: currency === "USD" ? 88 : 11.5 } });
  expect(response.status(), await response.text()).toBe(200);
}

/** ORD-3 in `currency` (the supplier is switched to it first), ordered today. */
async function placeOrder(api: Api, supplier: { id: string; name: string }, currency: Currency, lines: Line[]) {
  await setCurrency(api, supplier.id, currency);
  const { items } = await api.options();
  const body = {
    supplierId: supplier.id,
    currency,
    orderDate: today(),
    deliveryDate: addDays(today(), 30),
    lines: lines.map(({ item, ...line }) => ({ itemId: items.find((i) => i.name === item)!.id, ...line })),
  };
  const response = await api.post("/orders", body);
  expect(response.status(), await response.text()).toBe(201);
  const order = ((await response.json()) as { order: CreatedOrder }).order;
  // Received in full: an order is worth its received quantity x rate (owner rule of 2026-11-23).
  await api.receive(order.po, Object.fromEntries(lines.map((line) => [line.item, line.quantity])));
  return order;
}

test("a supplier's detail: opened from the report, its totals per currency, its own lists, filters, pages and the way back", async ({ page, api }) => {
  test.setTimeout(180_000);
  const month = today().slice(0, 7);
  const supplier = await newSupplier(api, {
    name: `Detail Supplier ${tag()}`,
    contactPerson: "Ms. Lin Detail",
    phone: "+86 100 2000 3000",
    city: "Wenzhou",
    address: "8 Harbour Road, Wenzhou",
  });
  // CNY: ¥1,200 (¥1,000 + ¥200); ten ¥50 payments to the CNY account on the last ten days at 12, and ¥100 today at 12.
  const cny = await placeOrder(api, supplier, "CNY", [
    { item: "Denim jeans", quantity: 100, rateCny: 10 },
    { item: "Cotton fabric", quantity: 50, rateCny: 4 },
  ]);
  for (let day = 1; day <= 10; day++) await api.paySupplier(supplier.id, { amount: 50, rateInr: 12, paidOn: today(-day) });
  // USD: $200, $80 to the USD account today at 88 (₹7,040).
  const usd = await placeOrder(api, supplier, "USD", [{ item: "Polo shirts", quantity: 40, rateCny: 5 }]);
  await api.paySupplier(supplier.id, { amount: 80, currency: "USD", rateInr: 88 });
  // Back to yuan: the USD order keeps its currency (and the rate it was placed at), the supplier's page shows yuan.
  await setCurrency(api, supplier.id, "CNY");
  await api.paySupplier(supplier.id, { amount: 100, currency: "CNY", rateInr: 12 });
  // Sea freight to a shipping agent on the same order, and another supplier's order: neither belongs on this page.
  await api.payAgent(cny.id, { amountCny: 999, rateInr: 12 });
  const other = await api.createOrder({ deposits: [{ amountCny: 77, rateInr: 12 }] });

  const detail = `${REPORT}/${supplier.id}`;
  const back = page.getByRole("banner").getByRole("link", { name: "Payments per supplier", exact: true });
  const reportRows = page.getByRole("table").getByRole("row").filter({ hasText: supplier.name });

  await test.step("the report's supplier name and its row open this supplier's detail with the period", async () => {
    await page.goto(`${REPORT}?period=${month}`);
    // One row per currency.
    await expect(reportRows).toHaveCount(2);
    await reportRows.first().getByRole("link", { name: supplier.name }).click();
    await expect(page).toHaveURL(`${detail}?period=${month}`);
    await expect(page.getByRole("heading", { level: 1, name: supplier.name })).toBeVisible();
    await expect(page.getByRole("banner").getByText(periodPill(today()), { exact: true })).toBeVisible();

    await expect(back).toHaveAttribute("href", `${REPORT}?period=${month}`);
    await back.click();
    await expect(page).toHaveURL(`${REPORT}?period=${month}`);
    await expect(page.getByRole("heading", { level: 1, name: "Payments per supplier" })).toBeVisible();
    // A click anywhere on the row (here its Orders cell) opens the detail too.
    await reportRows.filter({ hasText: usd.po }).getByRole("cell").nth(1).click();
    await expect(page).toHaveURL(`${detail}?period=${month}`);
    await expect(page.getByRole("heading", { level: 1, name: supplier.name })).toBeVisible();
  });

  await test.step("filtered by supplier too, the detail keeps both filters for the way back", async () => {
    await page.goto(`${REPORT}?period=${month}&supplier=${supplier.id}`);
    await reportRows.first().getByRole("link", { name: supplier.name }).click();
    await expect(page).toHaveURL(`${detail}?period=${month}&supplier=${supplier.id}`);
    await expect(back).toHaveAttribute("href", `${REPORT}?period=${month}&supplier=${supplier.id}`);
  });

  await test.step("overview: the supplier's details and its totals, one figure per currency", async () => {
    await expect(kv(page, "Name")).toHaveText(supplier.name);
    await expect(kv(page, "Supplier ID")).toHaveText(supplier.id);
    await expect(kv(page, "Contact person")).toHaveText("Ms. Lin Detail");
    await expect(kv(page, "Phone")).toHaveText("+86 100 2000 3000");
    await expect(kv(page, "City")).toHaveText("Wenzhou");
    await expect(kv(page, "Address")).toHaveText("8 Harbour Road, Wenzhou");
    await expect(kv(page, "Preferred currency")).toHaveText("¥ Chinese yuan");
    await expect(kv(page, "Status")).toHaveText("Active");

    await expect(kpiTexts(page, "Orders")).toHaveText(["Orders", "2", "2 open"]);
    await expect(kpiTexts(page, "Payment transactions")).toHaveText(["Payment transactions", "12", "paid and due"]);
    await expect(kpiTexts(page, "Line items")).toHaveText(["Line items", "3", "3 products"]);
    // Yuan and dollars side by side, never one summed number; INR (payment-day rates) adds up; the agent's ¥999 is out.
    await expect(kpiTexts(page, "Order value (received)")).toHaveText(["Order value (received)", "¥1,200 · $200", "all stages"]);
    await expect(kpiTexts(page, "Settled").nth(1)).toHaveText("¥600 · $80");
    await expect(kpiTexts(page, "Settled").nth(2)).toContainText("₹14,240 paid at payment-day rates");
    await expect(kpiTexts(page, "Outstanding").nth(1)).toHaveText("¥600 · $120");
    // The ledger accounts, one per currency, signed: both payable.
    await expect(kpi(page, "CNY account")).toContainText("¥600.00");
    await expect(kpi(page, "CNY account")).toContainText("Payable to supplier");
    await expect(kpi(page, "USD account")).toContainText("$120.00");
    await expect(kpi(page, "USD account")).toContainText("Payable to supplier");
  });

  const payments = card(page, "Payments");
  const paymentRows = payments.getByRole("row");
  const orders = card(page, "Orders");
  const orderRows = orders.getByRole("row");
  const products = card(page, "Products");
  const id = /^[0-9a-f]{8}$/;

  await test.step("payments: this supplier's only, newest first, ten to a page", async () => {
    await expect(payments.getByText("Showing 1 to 10 of 12 payments")).toBeVisible();
    await expect(paymentRows).toHaveCount(11);
    // Payments to the account carry no PO; the agent's sea freight is not here.
    await expect(paymentRows.filter({ hasText: "Supplier payment" })).toHaveCount(10);
    await expect(payments.getByText("¥999")).toHaveCount(0);
    const todays = [
      [id, longDate(today()), "–", "Supplier payment", "Bank transfer", "CNY", "¥100", "₹1,200", "Paid"],
      [id, longDate(today()), "–", "Supplier payment", "Bank transfer", "USD", "$80", "₹7,040", "Paid"],
    ];
    const first = (await paymentRows.nth(1).getByRole("cell").nth(5).textContent()) === "USD" ? todays.toReversed() : todays;
    await expect(paymentRows.nth(1).getByRole("cell")).toHaveText(first[0]!);
    await expect(paymentRows.nth(2).getByRole("cell")).toHaveText(first[1]!);
    await expect(paymentRows.nth(3).getByRole("cell")).toHaveText([id, longDate(today(-1)), "–", "Supplier payment", "Bank transfer", "CNY", "¥50", "₹600", "Paid"]);

    await payments.getByRole("button", { name: "Page 2" }).click();
    await expect(page).toHaveURL(new RegExp(`\\?period=${month}&supplier=${supplier.id}&paymentsPage=2$`));
    await expect(payments.getByText("Showing 11 to 12 of 12 payments")).toBeVisible();
    await expect(payments.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    await expect(paymentRows).toHaveCount(3);
    await expect(paymentRows.nth(1).getByRole("cell").nth(1)).toHaveText(longDate(today(-9)));
    await expect(paymentRows.nth(2).getByRole("cell").nth(1)).toHaveText(longDate(today(-10)));
  });

  await test.step("payment dates narrow the payments (back to page 1) and Clear restores them", async () => {
    await field(payments, /^From$/).fill(today(-3));
    await expect(page).toHaveURL(new RegExp(`&paymentFrom=${today(-3)}$`));
    await field(payments, /^To$/).fill(today(-2));
    await expect(page).toHaveURL(new RegExp(`&paymentFrom=${today(-3)}&paymentTo=${today(-2)}$`));
    await expect(payments.getByText("Showing 1 to 2 of 2 payments")).toBeVisible();
    await expect(paymentRows).toHaveCount(3);
    await expect(paymentRows.nth(1).getByRole("cell").nth(1)).toHaveText(longDate(today(-2)));
    await expect(paymentRows.nth(2).getByRole("cell").nth(1)).toHaveText(longDate(today(-3)));
    // The summary follows the period only.
    await expect(kpiTexts(page, "Payment transactions").nth(1)).toHaveText("12");

    await payments.getByRole("button", { name: "Clear" }).click();
    await expect(page).toHaveURL(`${detail}?period=${month}&supplier=${supplier.id}`);
    await expect(payments.getByText("Showing 1 to 10 of 12 payments")).toBeVisible();
  });

  await test.step("orders: both, newest first, each in its own currency; the stage filter writes the URL", async () => {
    await expect(orderRows).toHaveCount(3);
    const dates = [longDate(today()), longDate(addDays(today(), 30))];
    await expect(orderRows.nth(1).getByRole("cell")).toHaveText([usd.po, ...dates, "40 pcs", "$200", "$80", "$120", "Partly paid", /\S/]);
    await expect(orderRows.nth(2).getByRole("cell")).toHaveText([cny.po, ...dates, "100 pcs · 50 m", "¥1,200", "¥600", "¥600", "Partly paid", /\S/]);

    await orders.getByRole("button", { name: "Stage: All stages" }).click();
    // Both are received (stage 2), so none is at stage 3.
    await page.getByRole("menuitemradio", { name: "3. Container loading" }).click();
    await expect(page).toHaveURL(new RegExp(`&stage=3$`));
    await expect(orders.getByText("No orders at this stage.")).toBeVisible();
    await expect(kpiTexts(page, "Orders").nth(1)).toHaveText("2");
    await orders.getByRole("button", { name: "Stage: 3. Container loading" }).click();
    await page.getByRole("menuitemradio", { name: "2. Receiving in China" }).click();
    await expect(page).toHaveURL(new RegExp(`&stage=2$`));
    await expect(orderRows).toHaveCount(3);
  });

  await test.step("products: one row per order line, in the line's currency", async () => {
    // Ordered, then Received (RPT-5D ordered/received, 102a191): every line here is received in full.
    await expect(products.getByRole("row")).toHaveCount(4);
    await expect(products.getByRole("row").nth(1).getByRole("cell")).toHaveText(["Polo shirts", usd.po, "40 pcs", "40 pcs", "$5.00", "$200", "USD"]);
    await expect(products.getByRole("row").nth(2).getByRole("cell")).toHaveText(["Denim jeans", cny.po, "100 pcs", "100 pcs", "¥10.00", "¥1,000", "CNY"]);
    await expect(products.getByRole("row").nth(3).getByRole("cell")).toHaveText(["Cotton fabric", cny.po, "50 m", "50 m", "¥4.00", "¥200", "CNY"]);
    for (const list of [payments, orders, products]) await expect(list.getByText(other.po)).toHaveCount(0);
  });

  await test.step("the supplier ledger: the whole statement with the order debits and payments, newest first", async () => {
    const ledger = card(page, "Supplier ledger");
    // Each order: placed with nothing received (no change), then its receipt's order change (owner rule of 2026-11-23).
    await expect(ledger.getByRole("row").filter({ hasText: "Nothing received" })).toHaveCount(2);
    const changes = ledger.getByRole("row").filter({ hasText: "Order change" });
    await expect(changes).toHaveCount(2);
    await expect(changes.filter({ hasText: cny.po })).toContainText("−¥1,200.00");
    await expect(changes.filter({ hasText: usd.po })).toContainText("−$200.00");
  });

  await test.step("Back keeps the report's period and supplier, not the detail's own filters", async () => {
    await expect(back).toHaveAttribute("href", `${REPORT}?period=${month}&supplier=${supplier.id}`);
    await back.click();
    await expect(page).toHaveURL(`${REPORT}?period=${month}&supplier=${supplier.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Payments per supplier" })).toBeVisible();
  });

  await test.step("a PO opens its order", async () => {
    await page.goto(detail);
    await orders.getByRole("link", { name: cny.po }).click();
    await expect(page).toHaveURL(`/orders/${cny.po}`);
    await expect(page.getByRole("heading", { level: 1, name: cny.po })).toBeVisible();
  });
});

test("a supplier with no orders shows zeros and an empty state in each list", async ({ page, api }) => {
  // Contact details left out, paid in dollars.
  const supplier = await newSupplier(api, { name: `Detail Empty ${tag()}`, currency: "USD" });
  await page.goto(`${REPORT}/${supplier.id}`);
  await expect(page.getByRole("heading", { level: 1, name: supplier.name })).toBeVisible();
  for (const label of ["Contact person", "Phone", "City", "Address"]) await expect(kv(page, label)).toHaveText("–");
  await expect(kv(page, "Preferred currency")).toHaveText("$ US dollar");
  await expect(kpiTexts(page, "Orders")).toHaveText(["Orders", "0", "0 open"]);
  await expect(kpiTexts(page, "Order value (received)").nth(1)).toHaveText("$0");
  await expect(kpiTexts(page, "Outstanding").nth(1)).toHaveText("$0");
  for (const text of ["No payments yet.", "No orders yet.", "No order lines yet."]) await expect(page.getByText(text, { exact: true })).toBeVisible();
  // The ledger card's statement is empty too.
  await expect(card(page, "Supplier ledger")).toContainText("No entries yet.");

  const month = today().slice(0, 7);
  await page.goto(`${REPORT}/${supplier.id}?period=${month}&stage=2&paymentFrom=${today(-5)}`);
  await expect(page.getByRole("banner").getByText(periodPill(today()), { exact: true })).toBeVisible();
  for (const text of ["No payments in these dates.", "No orders in this period.", "No order lines in this period."]) {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }
});

test("an unknown or malformed supplier id shows the not-found page", async ({ page }) => {
  for (const id of ["00000000-0000-4000-8000-000000000000", "not-a-supplier"]) {
    await page.goto(`${REPORT}/${id}`);
    await expect(page.getByText("Not found", { exact: true })).toBeVisible();
    await expect(page.getByText("This record doesn't exist, or its link is wrong.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to Orders" })).toBeVisible();
  }
});

test.describe("without Reports access", () => {
  test.use({ storageState: PROCUREMENT_STATE });

  test("Procurement is sent to its landing page, and the API refuses the detail", async ({ page }) => {
    const options = await page.request.get("/api/v1/orders/options");
    const { suppliers } = (await options.json()) as { suppliers: { id: string }[] };
    await page.goto(`${REPORT}/${suppliers[0]!.id}?period=${today().slice(0, 7)}`);
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    expect((await page.request.get(`/api/v1/reports/payments-per-supplier/${suppliers[0]!.id}`)).status()).toBe(403);
  });
});
