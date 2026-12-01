import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./live-api";

// Performance pass 3 (2026-12-01): route loading UIs (the real header at once, the page's shape in its place), the
// sidebar menu without a scrollbar, and the compact pager. Role/label locators (hidden <Activity> routes stay in the DOM).

test.use({ viewport: { width: 1440, height: 900 } });
test.describe.configure({ timeout: 180_000 });

type Shifts = { __shifts: number };

/** Holds the page render of `path` (its RSC request, not prefetches) for `ms`; returns the held requests. */
async function slowRender(page: Page, path: string, ms: number) {
  const held: string[] = [];
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      const headers = route.request().headers();
      if (headers.rsc && !headers["next-router-prefetch"]) {
        held.push(route.request().url());
        await new Promise((resolve) => setTimeout(resolve, ms));
      }
      await route.fallback();
    },
  );
  return held;
}

/** Sums every layout shift from now on, including those right after input (stricter than CLS). */
const watchShifts = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as Shifts).__shifts = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) (window as unknown as Shifts).__shifts += (entry as PerformanceEntry & { value: number }).value;
    }).observe({ type: "layout-shift" });
  });
const shifts = (page: Page) => page.evaluate(() => (window as unknown as Shifts).__shifts);

test("Payments to Orders under a slow server: the header and the list's shape show at once, then the table takes their place without a shift", async ({ page, api }) => {
  // Ten rows and the pager on page 1, as the shape draws them.
  for (let total = (await api.get<unknown[]>("/orders")).length; total < 11; total++) await api.createOrder();
  await page.goto("/payments");
  await expect(page.getByRole("heading", { level: 2, name: "Payments by order" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const held = await slowRender(page, "/orders", 2500);
  await watchShifts(page);

  const start = Date.now();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Orders", exact: true }).click();
  const loading = page.getByRole("status", { name: "Loading Orders" });
  const title = page.getByRole("heading", { level: 1, name: "Orders" });
  await expect(title).toBeVisible({ timeout: 1000 });
  await expect(loading).toBeVisible({ timeout: 1000 });
  const firstFeedback = Date.now() - start;
  // The render is held for 2.5 s: the header and shape come from the prefetched shell, not from the server.
  expect(firstFeedback).toBeLessThan(1000);
  await expect(page.getByRole("navigation", { name: "Orders lists" }).getByRole("link", { name: /All orders/ })).toHaveAttribute("aria-current", "page");
  const shapeTitle = await title.boundingBox();
  const shapeCard = await loading.locator(".rounded-xl").first().boundingBox();

  await expect(loading).toHaveCount(0, { timeout: 15_000 });
  const table = page.getByRole("table").filter({ visible: true });
  await expect(table.getByRole("row")).toHaveCount(11);
  const card = await table.locator("xpath=ancestor::div[contains(@class, 'rounded-xl')][1]").boundingBox();
  expect(await title.boundingBox()).toEqual(shapeTitle);
  for (const side of ["x", "y", "width", "height"] as const) expect(Math.abs(card![side] - shapeCard![side]), side).toBeLessThanOrEqual(1);
  expect(await shifts(page)).toBeLessThan(0.01);
  expect(held).toHaveLength(1);
  test.info().annotations.push({ type: "first feedback", description: `${firstFeedback} ms (render held 2500 ms)` });
});

/** The menu's scroll box: scrollbar width (offsetWidth - clientWidth), scroll position and overflow. */
const box = (nav: Locator) =>
  nav.evaluate((el) => ({
    scrollbar: (el as HTMLElement).offsetWidth - el.clientWidth,
    top: el.scrollTop,
    overflow: el.scrollHeight - el.clientHeight,
    overscroll: getComputedStyle(el).overscrollBehaviorY,
  }));

async function expectScrollsWithoutScrollbar(page: Page, nav: Locator) {
  const before = await box(nav);
  expect(before.overflow, "the menu is taller than its box").toBeGreaterThan(0);
  expect(before.scrollbar).toBe(0);
  expect(before.overscroll).toBe("contain");
  // Wheel (and trackpad).
  await nav.hover();
  await page.mouse.wheel(0, 400);
  await expect.poll(async () => (await box(nav)).top).toBeGreaterThan(0);
  // Keyboard: back to the top, then Tab from the first item to the last; the focused link scrolls into view.
  await nav.evaluate((el) => (el.scrollTop = 0));
  const users = nav.getByRole("link", { name: "Users", exact: true });
  await nav.getByRole("link", { name: "Dashboard", exact: true }).focus();
  for (let i = 0; i < 30 && !(await users.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(users).toBeFocused();
  await expect(users).toBeInViewport();
  await expect(users).not.toHaveCSS("box-shadow", "none");
  expect((await box(nav)).top).toBeGreaterThan(0);
  expect((await box(nav)).scrollbar).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test("the sidebar menu scrolls by wheel and keyboard with no scrollbar drawn, on a desktop and in the phone sheet", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 560 });
  await page.goto("/orders");
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  await expectScrollsWithoutScrollbar(page, page.getByRole("navigation", { name: "Main" }).filter({ visible: true }));
  // The page's own scrollbar is untouched.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth)).not.toBe("none");

  await page.setViewportSize({ width: 390, height: 600 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expectScrollsWithoutScrollbar(page, page.getByRole("dialog").getByRole("navigation", { name: "Main" }));
});

test("the pager stays one compact row at many pages: first, last, the current page and its neighbours", async ({ page, api }) => {
  let total = (await api.get<unknown[]>("/orders")).length;
  for (; total < 81; total++) await api.createOrder();
  const last = Math.ceil(total / 10);
  await page.goto("/orders");
  const pager = page.getByRole("navigation", { name: "Table pagination" }).filter({ visible: true });
  const pages = pager.getByRole("button", { name: /^Page \d+$/ });
  const buttons = pager.locator(":scope > div");
  await expect(pager.getByText(`Showing 1 to 10 of ${total} orders`)).toBeVisible();
  await expect(pages).toHaveText(["1", "2", "3", "4", "5", String(last)]);
  expect((await buttons.boundingBox())!.height).toBeLessThanOrEqual(30);

  await pager.getByRole("button", { name: "Page 5", exact: true }).click();
  await expect(pages).toHaveText(["1", "4", "5", "6", String(last)]);
  const five = pager.getByRole("button", { name: "Page 5", exact: true });
  await expect(five).toHaveAttribute("aria-current", "page");
  await expect(five).toBeFocused();
  // The keyboard moves on from the focused page: Tab to page 6, Enter.
  await page.keyboard.press("Tab");
  await expect(pager.getByRole("button", { name: "Page 6", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(pager.getByRole("button", { name: "Page 6", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(pager.getByText(new RegExp(`^Showing 51 to 60 of ${total} orders$`))).toBeVisible();

  await pager.getByRole("button", { name: `Page ${last}`, exact: true }).click();
  await expect(pager.getByText(new RegExp(`^Showing ${(last - 1) * 10 + 1} to ${total} of ${total} orders$`))).toBeVisible();
  await expect(pages).toHaveText(["1", ...[4, 3, 2, 1].map((back) => String(last - back)), String(last)]);
  await expect(pager.getByRole("button", { name: "Next page" })).toBeDisabled();

  // A phone: the buttons still fit one row, and the page never scrolls sideways.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await buttons.boundingBox())!.height).toBeLessThanOrEqual(30);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
