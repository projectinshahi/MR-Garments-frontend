import type { Page } from "@playwright/test";

import { expect, test } from "./live-api";

// Performance Phase 2, pass 1: dialog bodies and the chart load on demand. Dialogs still open with the same focus,
// close with Escape and give focus back; Settings and Suppliers dialogs open in place (no server round trip) and
// their ?dialog= links still open on a full load. Role/label locators only.

test.use({ viewport: { width: 1440, height: 900 } });

/** Holds back every chunk whose code contains `marker` (a dialog's form) until `release` is called. */
async function holdChunk(page: Page, marker: string) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes(marker)) await released;
    await route.fulfill({ response, body });
  });
  return release;
}

test("Record payment: focus lands on Supplier and goes back to the button on Escape", async ({ page }) => {
  await page.goto("/payments");
  const trigger = page.getByRole("button", { name: "+ Record payment", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Record payment" });
  await expect(dialog.getByRole("combobox", { name: "Supplier" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("Record payment opened before its form has loaded: a spinner, then focus moves to Supplier", async ({ page }) => {
  const release = await holdChunk(page, "payment-supplier");
  // The frame's goto: the page's waits for network idle, which the held chunk never allows.
  await page.mainFrame().goto("/payments");
  await page.getByRole("button", { name: "+ Record payment", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Record payment" });
  await expect(dialog.getByRole("status", { name: "Loading" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
  release();
  await expect(dialog.getByRole("combobox", { name: "Supplier" })).toBeFocused();
  await expect(dialog.getByRole("status", { name: "Loading" })).toHaveCount(0);
});

test("Settings: Add and Edit open in place with no server request; a ?dialog= link opens on a full load", async ({ page }) => {
  await page.goto("/settings/items");
  const dialogRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("dialog=")) dialogRequests.push(request.url());
  });
  await page.getByRole("link", { name: "+ Add item" }).click();
  const add = page.getByRole("dialog", { name: "Add item" });
  await expect(add.getByLabel(/^Item name/)).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/items\?dialog=add$/);
  // As the reference: the dialog itself takes focus, no field.
  await expect(add).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(add).toBeHidden();
  await expect(page).toHaveURL(/\/settings\/items$/);

  await page.getByRole("link", { name: /^Edit / }).first().click();
  const edit = page.getByRole("dialog", { name: "Edit item" });
  await expect(edit.getByRole("button", { name: "Save item" })).toBeVisible();
  await expect(page).toHaveURL(/\?dialog=edit&id=/);
  await edit.getByRole("button", { name: "Cancel" }).click();
  await expect(edit).toBeHidden();
  expect(dialogRequests).toEqual([]);

  await page.goto("/settings/items?dialog=add");
  await expect(page.getByRole("dialog", { name: "Add item" }).getByLabel(/^Item name/)).toBeVisible();
});

test("Suppliers: Edit supplier from the More menu opens in place, and the page stays usable after closing", async ({ page }) => {
  await page.goto("/suppliers");
  await page.getByRole("button", { name: /^More actions for / }).first().click();
  await page.getByRole("menuitem", { name: "Edit supplier" }).click();
  const edit = page.getByRole("dialog", { name: "Edit supplier" });
  await expect(edit.getByLabel("Supplier code")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(edit).toBeHidden();
  await expect(page.locator("body")).not.toHaveCSS("pointer-events", "none");
  await page.getByRole("link", { name: "Add Supplier" }).click();
  await expect(page.getByRole("dialog", { name: "Add supplier" }).getByLabel("Supplier code")).toBeVisible();
});

// It has no DialogTrigger, so Radix gives focus back to nothing when it closes: as before this change.
test("Edit order: opens from the button and from ?edit=1, focused on the dialog; Escape closes it", async ({ page, api }) => {
  const { po } = await api.createOrder();
  const href = `/orders/${encodeURIComponent(po)}`;
  await page.goto(href);
  await page.getByRole("button", { name: "Edit order" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit order" });
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.goto(`${href}?edit=1`);
  await expect(page.getByRole("dialog", { name: "Edit order" })).toBeVisible();
});

test("Calendar: the deliveries chart draws once recharts has loaded", async ({ page }) => {
  await page.goto("/calendar");
  await expect(page.getByRole("figure", { name: "Deliveries per day, next 7 days" }).locator("svg.recharts-surface")).toBeVisible();
});
