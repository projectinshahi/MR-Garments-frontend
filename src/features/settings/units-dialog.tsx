"use client";

import dynamic from "next/dynamic";

import { DialogBodyLoading, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import type { UnitRow } from "@/lib/api/types";

import { type Deletable, listFact, orDash, SettingsDialog, useSettingsDialog } from "./settings-dialog";

// Add or edit unit: no reference design, so it is built like Teams (in the style of 53_17.4_Add_supplier). The checks
// mirror the API's, with its messages (backend master-data/units.routes.ts MESSAGES), so both sides say the same thing.

export const UNITS_PATH = "/settings/units";

export const UNIT_TEXT = {
  nameEmpty: "Enter the unit name.",
  nameTooLong: "Use 50 characters or fewer.",
  symbolTooLong: "Use 10 characters or fewer.",
  added: "Unit added",
  saved: "Unit saved",
  deactivate: "An inactive unit can no longer be chosen for a new item. Items that already use it keep it.",
};

/** The unit as its Delete sees it: the edit dialog's and the table row's. */
export const unitDeletable = (row: UnitRow): Deletable => ({
  path: `/units/${row.id}`,
  id: row.id,
  name: row.name,
  noun: "unit",
  active: row.status === "Active",
  deactivateNote: UNIT_TEXT.deactivate,
  usedBy: "items",
  details: [
    ["Symbol", orDash(row.symbol)],
    ["Used by items", listFact(row.usedByItems)],
  ],
});

// The form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of the Add link.
export const loadUnitForm = () => import("./units-form");
const UnitForm = dynamic(() => loadUnitForm().then((m) => m.UnitForm), { loading: DialogBodyLoading });

/** Add (?dialog=add) or edit (?dialog=edit&id=) a unit; render inside <Suspense>. Saving as Inactive asks first. */
export function UnitDialog({ rows }: { rows: UnitRow[] }) {
  const { open, id, close, saved } = useSettingsDialog(UNITS_PATH);
  usePreloadWhenIdle(loadUnitForm);
  const row = open === "edit" ? rows.find((unit) => unit.id === id) : undefined;
  return (
    <SettingsDialog
      open={open === "add" || !!row}
      onClose={close}
      title={row ? "Edit unit" : "Add unit"}
      description={row ? "Changes show wherever items are counted in this unit." : "Add a unit so items can be counted in it."}
    >
      <UnitForm key={row?.id ?? "add"} row={row} onCancel={close} onSaved={() => saved(row ? UNIT_TEXT.saved : UNIT_TEXT.added)} />
    </SettingsDialog>
  );
}
