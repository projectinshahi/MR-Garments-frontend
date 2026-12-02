import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { expect, test, today } from "./live-api";
import { downloadReport } from "./report-download";

// Client changes 3 (2026-12-02): a supplier's Orders and Payments downloads (only that supplier, every row), the
// Payments per supplier "See more" / "See less", and a long item name beside its quantity on the Orders list.
// Role/label locators only (hidden <Activity> routes stay in the DOM).

test.describe.configure({ timeout: 180_000 });

const LONG_ITEM = "Premium stretch cotton twill fabric with reinforced double stitching and extra wide selvedge edge";
const visible = (page: Page) => page.locator("main").filter({ visible: true }).first();

test("Payments per supplier: three POs, then See more shows the rest and See less folds them back", async ({ page, api }) => {
  const supplier = await api.newSupplier("SeeMore");
  const pos: string[] = [];
  for (let i = 0; i < 5; i++) pos.push((await api.createOrder({ supplier: supplier.name })).po);
  for (const [width, height] of [[1440, 900], [390, 844]] as const) await test.step(`${width}px`, async () => {
    await page.setViewportSize({ width, height });
    await page.goto("/reports/payments-per-supplier");
    const row = page.getByRole("row").filter({ hasText: supplier.name }).filter({ visible: true }).first();
    const more = row.getByRole("button", { name: "See more (+2)" });
    await expect(more).toHaveAttribute("aria-expanded", "false");
    // How many of the supplier's five POs the row writes out.
    const countIn = async () => {
      const text = (await row.textContent()) ?? "";
      return pos.filter((po) => text.includes(po)).length;
    };
    expect(await countIn()).toBe(3);
    await more.click();
    const less = row.getByRole("button", { name: "See less" });
    await expect(less).toHaveAttribute("aria-expanded", "true");
    expect(await countIn()).toBe(5);
    // The click stays on the report (the rest of the row opens the supplier's detail), and the opened list wraps inside
    // the table, which scrolls in its card: the page itself never scrolls sideways.
    await expect(page).toHaveURL(/\/reports\/payments-per-supplier/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await less.click();
    await expect(row.getByRole("button", { name: "See more (+2)" })).toBeVisible();
    expect(await countIn()).toBe(3);
  });
});

test("Orders: a long item name wraps beside its quantity and unit, which stay fully visible", async ({ page, api }) => {
  const created = await api.post("/items", { name: LONG_ITEM, countedIn: "Metres", price: 10 });
  expect([201, 409]).toContain(created.status());
  const order = await api.createOrder({ lines: [{ item: LONG_ITEM, quantity: 1200, rateCny: 10 }] });
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]] as const) {
    await test.step(`${width}px`, async () => {
      await page.setViewportSize({ width, height });
      await page.goto("/orders");
      const search = page.getByRole("searchbox", { name: "Search PO, item or supplier" }).filter({ visible: true });
      if (await search.count()) await search.first().fill(order.po);
      const row = visible(page).getByRole("row").filter({ hasText: order.po }).first();
      await expect(row).toBeVisible();
      const name = row.locator(`span[title="${LONG_ITEM}"]`);
      const quantity = name.locator("xpath=following-sibling::span[1]");
      await expect(quantity).toHaveText("· 1,200 m");
      await name.scrollIntoViewIfNeeded();
      const [n, q, cell] = await Promise.all([name.boundingBox(), quantity.boundingBox(), name.locator("xpath=ancestor::td[1]").boundingBox()]);
      // Side by side, never on top of each other, and the quantity inside its own cell (not under the next column).
      expect(n!.x + n!.width).toBeLessThanOrEqual(q!.x + 0.5);
      expect(q!.x + q!.width).toBeLessThanOrEqual(cell!.x + cell!.width + 0.5);
      expect(q!.width).toBeGreaterThan(30);
      // The name wraps (at most two lines) instead of running out of the column.
      expect(n!.height).toBeGreaterThan(20);
      expect(n!.height).toBeLessThanOrEqual(40);
    });
  }
});

test("Supplier page: the Orders and Payments downloads hold every row of that supplier, and only that supplier", async ({ page, api }) => {
  // 26 of each: one more than a history page (25), so a file with every PO and reference is not just the page shown.
  const run = randomUUID().slice(0, 6);
  const supplier = await api.newSupplier("Downloads");
  const other = await api.newSupplier("Others");
  const otherOrder = await api.createOrder({ supplier: other.name });
  await api.paySupplier(other.id, { amount: 5, rateInr: 12.5, reference: `OTHER-${run}` });
  const pos: string[] = [];
  const references: string[] = [];
  for (let i = 0; i < 26; i++) {
    pos.push((await api.createOrder({ supplier: supplier.name })).po);
    references.push(`DL-${run}-${i}`);
    await api.paySupplier(supplier.id, { amount: 10 + i, rateInr: 12.5, reference: references[i] });
  }
  const name = (kind: string) => `supplier-${kind}-${slug(supplier.name)}-${today()}.csv`;

  await test.step("Orders tab", async () => {
    await page.goto(`/suppliers/${supplier.id}/orders`);
    await expect(page.getByText(/ of 26\b/).filter({ visible: true }).first()).toBeVisible();
    const file = await downloadReport(page, "CSV");
    expect(file.name).toBe(name("orders"));
    expect(pos.filter((po) => !file.text.includes(po))).toEqual([]);
    expect(file.text).not.toContain(otherOrder.po);
    expect(file.text).not.toContain(other.name);
  });

  await test.step("Payments tab", async () => {
    await page.goto(`/suppliers/${supplier.id}/payments`);
    const file = await downloadReport(page, "CSV");
    expect(file.name).toBe(name("payments"));
    expect(references.filter((reference) => !file.text.includes(reference))).toEqual([]);
    expect(file.text).not.toContain(`OTHER-${run}`);
  });
});

/** The file name's supplier part, as the app writes it (src/features/supplier-ledger/ledger-files.ts `slug`). */
const slug = (value: string) => value.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
