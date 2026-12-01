"use client";

import dynamic from "next/dynamic";

import { DialogBodyLoading, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import type { LocationRow } from "@/lib/api/types";

import { type Deletable, listFact, orDash, SettingsDialog, useSettingsDialog } from "./settings-dialog";

// No reference design: built from the shared dialog in the style of 53_17.4_Add_supplier_(pop-up).jpeg.

export const OFFICES_PATH = "/settings/offices";

// Proposed wording, the same as the API's.
export const OFFICE_TEXT = {
  nameEmpty: "Enter the office or warehouse name.",
  typeEmpty: "Choose a type.",
  added: "Office or warehouse added",
  saved: "Office or warehouse saved",
  deactivate: "An inactive office or warehouse no longer appears when recording receipts or assigning users. Users already there keep it.",
};

/** The office or warehouse as its Delete sees it: the edit dialog's and the table row's. */
export const officeDeletable = (row: LocationRow): Deletable => ({
  path: `/locations/${row.id}`,
  id: row.id,
  name: row.name,
  noun: "office or warehouse",
  active: row.status === "Active",
  deactivateNote: OFFICE_TEXT.deactivate,
  usedBy: "users, China receipts, trips or warehouse receipts",
  details: [
    ["Office type", row.type],
    ["Country", row.country],
    ["Address", orDash(row.address)],
    ["Staff", listFact(row.staff)],
  ],
});

// The form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of the Add link.
export const loadOfficeForm = () => import("./offices-form");
const OfficeForm = dynamic(() => loadOfficeForm().then((m) => m.OfficeForm), { loading: DialogBodyLoading });

/**
 * Add (?dialog=add) or edit (?dialog=edit&id=) an office or warehouse; render inside <Suspense>. The type is chosen
 * once: the edit form shows it read-only. Saving as Inactive asks first.
 */
export function OfficeDialog({ rows }: { rows: LocationRow[] }) {
  const { open, id, close, saved } = useSettingsDialog(OFFICES_PATH);
  usePreloadWhenIdle(loadOfficeForm);
  const row = open === "edit" ? rows.find((location) => location.id === id) : undefined;
  return (
    <SettingsDialog
      open={open === "add" || !!row}
      onClose={close}
      title={row ? "Edit office or warehouse" : "Add office or warehouse"}
      description={row ? "Change the name, address or status. The type can't change." : "Add an office or warehouse so you can pick it when recording receipts or assigning users."}
    >
      <OfficeForm key={row?.id ?? "add"} row={row} onCancel={close} onSaved={() => saved(row ? OFFICE_TEXT.saved : OFFICE_TEXT.added)} />
    </SettingsDialog>
  );
}
