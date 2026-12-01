import type { Page, Request } from "@playwright/test";

import type { ReceiptListItem } from "../src/lib/api/types";
import type { WarehouseList } from "../src/lib/api/stages-types";
import { closedOrder, expect, kpi, monthTitle, num, test } from "./live-api";

// Performance pass 2 (2026-12-01): the Receiving, Warehouse and Landed cost pagers (10 rows a page; totals, KPIs and
// selection from every record), and the calendar and supplier overview changing their URL with no server render.
// Role/label locators only (hidden <Activity> routes stay in the DOM).

test.use({ viewport: { width: 1440, height: 900 } });
test.describe.configure({ timeout: 180_000 });

const pager = (page: Page) => page.getByRole("navigation", { name: "Table pagination" }).filter({ visible: true }).first();
const bodyRows = (page: Page) => page.locator("tbody tr").filter({ visible: true });

/** Counts the page renders a click starts (RSC requests that are not prefetches) and its API calls. */
function serverTrips(page: Page) {
  const trips = { renders: 0, api: [] as string[] };
  const count = (request: Request) => {
    const headers = request.headers();
    if (headers["rsc"] === "1" && !headers["next-router-prefetch"]) trips.renders++;
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/") && !path.includes("notifications")) trips.api.push(path);
  };
  page.on("request", count);
  return { trips, stop: () => page.off("request", count) };
}

/** Closed orders (receipt, container, clearing, trip, stocked warehouse receipt) until `rows` of the default warehouse hold `at least`. */
async function warehouseRows(api: Parameters<typeof closedOrder>[0], atLeast: number) {
  for (;;) {
    const list = await api.get<WarehouseList>("/warehouse-receipts");
    const shown = list.rows.filter((row) => row.location.id === list.warehouses[0]?.id);
    if (shown.length >= atLeast) return { list, shown };
    await closedOrder(api);
  }
}

test("Receiving, Warehouse and Landed cost: 10 rows a page, totals from every row, search back to page 1", async ({ page, api }) => {
  const { shown } = await warehouseRows(api, 12);
  const receipts = await api.get<ReceiptListItem[]>("/receipts");

  await test.step("Receiving: page 2, KPIs unchanged, a search goes back to page 1", async () => {
    await page.goto("/receiving");
    await expect(pager(page).getByText(`Showing 1 to 10 of ${receipts.length} receipts`)).toBeVisible();
    await expect(bodyRows(page)).toHaveCount(10);
    const partly = await kpi(page, "Partly received").textContent();
    await pager(page).getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(pager(page).getByRole("button", { name: "Page 2", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(pager(page).getByText(new RegExp(`^Showing 11 to \\d+ of ${receipts.length} receipts$`))).toBeVisible();
    await expect(kpi(page, "Partly received")).toHaveText(partly!);
    // Rows per page: 25 goes back to page 1 with up to 25 rows; the KPIs stay.
    await pager(page).getByRole("combobox", { name: /Rows per page/ }).selectOption("25");
    await expect(pager(page).getByText(`Showing 1 to ${Math.min(25, receipts.length)} of ${receipts.length} receipts`)).toBeVisible();
    await expect(bodyRows(page)).toHaveCount(Math.min(25, receipts.length));
    await expect(kpi(page, "Partly received")).toHaveText(partly!);
    const last = receipts.at(-1)!;
    await page.getByRole("searchbox", { name: "Search PO or supplier" }).fill(last.po);
    await expect(pager(page).getByText(/^Showing 1 to \d+ of \d+ receipts$/)).toBeVisible();
    await expect(bodyRows(page).filter({ hasText: last.po }).first()).toBeVisible();
  });

  await test.step("Warehouse: the totals row counts every row of the warehouse on every page", async () => {
    await page.goto("/warehouse");
    const total = page.getByRole("row").filter({ hasText: /^Total/ });
    const received = num(shown.reduce((sum, row) => sum + row.received, 0));
    await expect(pager(page).getByText(`Showing 1 to 10 of ${shown.length} items`)).toBeVisible();
    await expect(total).toContainText(`${shown.length} items`);
    await expect(total).toContainText(received);
    await pager(page).getByRole("button", { name: "Next page" }).click();
    await expect(pager(page).getByText(new RegExp(`^Showing 11 to \\d+ of ${shown.length} items$`))).toBeVisible();
    await expect(total).toContainText(`${shown.length} items`);
    await expect(total).toContainText(received);
    await page.getByRole("searchbox", { name: "Search item or PO" }).fill(shown[0]!.po);
    await expect(pager(page).getByText(/^Showing 1 to \d+ of \d+ items$/)).toBeVisible();
  });

  await test.step("Landed cost: the selected order stays selected (with its breakdown) while other pages show", async () => {
    await page.goto("/landed-cost");
    const kpiText = await kpi(page, "Total landed cost, finished orders").textContent();
    await expect(pager(page).getByText(/^Showing 1 to 10 of \d+ orders$/)).toBeVisible();
    await expect(bodyRows(page)).toHaveCount(10);
    await pager(page).getByRole("button", { name: "Page 2", exact: true }).click();
    const row = bodyRows(page).first();
    const po = (await row.getByRole("button").first().textContent())!;
    await row.click();
    await expect(row).toHaveAttribute("data-selected", "true");
    const breakdown = page.getByRole("heading", { level: 2, name: `${po} · ` });
    await expect(breakdown).toBeVisible();
    await pager(page).getByRole("button", { name: "Page 1", exact: true }).click();
    await expect(breakdown).toBeVisible();
    await expect(kpi(page, "Total landed cost, finished orders")).toHaveText(kpiText!);
  });

  await test.step("Landed cost: the search narrows the orders in the browser; KPIs stay; no request", async () => {
    const kpiText = await kpi(page, "Total landed cost, finished orders").textContent();
    const po = (await bodyRows(page).nth(3).getByRole("button").first().textContent())!;
    const { trips, stop } = serverTrips(page);
    await page.getByRole("searchbox", { name: "Search PO, item or supplier" }).fill(po);
    await expect(bodyRows(page).filter({ hasText: po }).first()).toBeVisible();
    await expect(pager(page).getByText(/^Showing 1 to \d+ of \d+ orders$/)).toBeVisible();
    // The first match is selected when the search hides the selected order.
    await expect(page.getByRole("heading", { level: 2, name: new RegExp(`^${po.replace(/[-.]/g, "\\$&")}`) })).toBeVisible();
    await expect(kpi(page, "Total landed cost, finished orders")).toHaveText(kpiText!);
    await page.getByRole("searchbox", { name: "Search PO, item or supplier" }).fill("no order is called this");
    await expect(page.getByText("No orders match this search.")).toBeVisible();
    stop();
    expect(trips).toEqual({ renders: 0, api: [] });
  });
});

test("Calendar: ‹ ›, the supplier filter and the tabs make no server render; Back and Forward follow the URL", async ({ page, api }) => {
  const year = 2040 + Math.floor(Math.random() * 50);
  const march = await api.createOrder({ supplier: "Foshan Fabrics", deliveryDate: `${year}-03-10` });
  const april = await api.createOrder({ supplier: "Yiwu Trims Ltd.", deliveryDate: `${year}-04-20` });
  await page.goto(`/calendar?month=${year}-03`);
  await expect(page.getByRole("table", { name: `March ${year}` }).getByRole("link", { name: march.po })).toBeVisible();

  const { trips, stop } = serverTrips(page);
  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page).toHaveURL(`/calendar?month=${year}-04`);
  await expect(page.getByRole("table", { name: `April ${year}` }).getByRole("link", { name: april.po })).toBeVisible();
  await page.getByRole("button", { name: "Supplier: All suppliers" }).click();
  await page.getByRole("menuitemradio", { name: "Foshan Fabrics", exact: true }).click();
  await expect(page).toHaveURL(`/calendar?month=${year}-04&supplier=Foshan+Fabrics`);
  await expect(page.getByText("No deliveries from Foshan Fabrics this month.")).toBeVisible();
  await page.getByRole("navigation", { name: "Calendar views" }).getByRole("link", { name: /List/ }).click();
  await expect(page).toHaveURL("/calendar/list?supplier=Foshan+Fabrics");
  await expect(page.getByRole("table").getByRole("link", { name: march.po })).toBeVisible();
  await expect(page.getByRole("table").getByRole("link", { name: april.po })).toHaveCount(0);
  stop();
  expect(trips).toEqual({ renders: 0, api: [] });

  // Back: the List tab, the supplier, then the month, each as the URL had it; Forward again.
  await page.goBack();
  await expect(page).toHaveURL(`/calendar?month=${year}-04&supplier=Foshan+Fabrics`);
  await expect(page.getByText("No deliveries from Foshan Fabrics this month.")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(`/calendar?month=${year}-04`);
  await expect(page.getByRole("button", { name: "Supplier: All suppliers" })).toBeVisible();
  await expect(page.getByRole("table", { name: `April ${year}` }).getByRole("link", { name: april.po })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(`/calendar?month=${year}-03`);
  await expect(page.getByRole("heading", { level: 2, name: monthTitle(`${year}-03-01`) })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(`/calendar?month=${year}-04`);
  await expect(page.getByRole("heading", { level: 2, name: `April ${year}` })).toBeVisible();

  // The URL is shareable: a full load of it shows the same view.
  await page.goto(`/calendar?month=${year}-04&supplier=Yiwu+Trims+Ltd.`);
  await expect(page.getByRole("button", { name: "Supplier: Yiwu Trims Ltd." })).toBeVisible();
  await expect(page.getByRole("table", { name: `April ${year}` }).getByRole("link")).toHaveText([april.po]);
});

test("Supplier overview: a list's page loads only RPT-5D, not the page; Back shows the first page again", async ({ page, api }) => {
  const supplier = await api.newSupplier("Pager Co");
  for (let i = 0; i < 11; i += 1) await api.createOrder({ supplier: supplier.name });
  await page.goto(`/suppliers/${supplier.id}`);
  const orders = page.getByRole("navigation", { name: "Table pagination" }).filter({ hasText: "orders" }).filter({ visible: true });
  await expect(orders.getByText("Showing 1 to 10 of 11 orders")).toBeVisible();

  const { trips, stop } = serverTrips(page);
  await orders.getByRole("button", { name: "Page 2", exact: true }).click();
  await expect(page).toHaveURL(`/suppliers/${supplier.id}?ordersPage=2`);
  await expect(orders.getByText("Showing 11 to 11 of 11 orders")).toBeVisible();
  stop();
  expect(trips).toEqual({ renders: 0, api: [`/api/v1/reports/payments-per-supplier/${supplier.id}`] });

  await page.goBack();
  await expect(page).toHaveURL(`/suppliers/${supplier.id}`);
  await expect(orders.getByText("Showing 1 to 10 of 11 orders")).toBeVisible();
  await expect(orders.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute("aria-current", "page");
});
