"use client";

import dynamic from "next/dynamic";

import { DialogBodyLoading, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import type { ItemRow, UnitRow } from "@/lib/api/types";

import { type Deletable, listFact, SettingsDialog, useSettingsDialog } from "./settings-dialog";
import { itemPriceText } from "./settings-logic";

export const DEACTIVATE_NOTE = "An inactive item no longer appears on new orders. Orders that already have it keep it.";

/** The item as its Delete sees it: the edit dialog's and the table row's. */
export const itemDeletable = (row: ItemRow): Deletable => ({
  path: `/items/${row.id}`,
  id: row.id,
  name: row.name,
  noun: "item",
  active: row.status === "Active",
  deactivateNote: DEACTIVATE_NOTE,
  usedBy: "orders",
  details: [
    ["Counted in", row.countedIn],
    ["Item price", itemPriceText(row.price)],
    ["Used in orders", listFact(row.usedInOrders)],
  ],
});

// Add or edit item: no reference design, so it is built like Add supplier (53). The checks mirror the API's, with
// its messages (backend master-data/items.routes.ts MESSAGES), so both sides say the same thing.

export const ITEMS_PATH = "/settings/items";

export const MESSAGES = {
  name: "Enter the item name.",
  nameTooLong: "Use 200 characters or fewer.",
  countedIn: "Choose a unit from the list.",
  price: "Enter a price of 0 or more with at most 2 decimals.",
};
export const SUCCESS = { itemAdded: "Item added", itemSaved: "Item saved" };

// The form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of the Add link.
export const loadItemForm = () => import("./items-form");
const ItemForm = dynamic(() => loadItemForm().then((m) => m.ItemForm), { loading: DialogBodyLoading });

/**
 * Add item (?dialog=add) or edit one row (?dialog=edit&id=), read with useSearchParams, so render it inside
 * <Suspense>. An id not in the list opens nothing. Saving toasts, closes and reloads the list from the server.
 */
export function ItemDialog({ rows, units }: { rows: ItemRow[]; units: UnitRow[] }) {
  const { open, id, close, saved } = useSettingsDialog(ITEMS_PATH);
  usePreloadWhenIdle(loadItemForm);
  const row = open === "edit" ? rows.find((item) => item.id === id) : undefined;
  return (
    <SettingsDialog
      open={open === "add" || !!row}
      onClose={close}
      title={row ? "Edit item" : "Add item"}
      description={row ? "Changes show wherever this item is used." : "Add a new item so you can pick it on an order."}
    >
      <ItemForm row={row} units={units} onCancel={close} onSaved={saved} />
    </SettingsDialog>
  );
}
