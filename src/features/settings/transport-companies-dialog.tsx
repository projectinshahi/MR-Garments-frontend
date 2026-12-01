"use client";

import dynamic from "next/dynamic";

import { DialogBodyLoading, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import type { TransportCompanyRow } from "@/lib/api/types";
import { formatNumber } from "@/lib/formatters";

import { addHref, type Deletable, orDash, SettingsDialog, useSettingsDialog } from "./settings-dialog";

export const DEACTIVATE_NOTE = "It won’t be offered on new trips. Trips that already use it keep it.";

/** The transport company as its Delete sees it: the edit dialog's and the table row's. */
export const transportCompanyDeletable = (row: TransportCompanyRow): Deletable => ({
  path: `/transport-companies/${row.id}`,
  id: row.id,
  name: row.name,
  noun: "transport company",
  active: row.status === "Active",
  deactivateNote: DEACTIVATE_NOTE,
  usedBy: "trips",
  details: [
    ["Contact person", orDash(row.contactPerson)],
    ["Phone", orDash(row.phone)],
    ["Trips so far", formatNumber(row.tripsSoFar)],
  ],
});

// No reference design: built from the Add supplier dialog (53_17.4) and the shared Settings dialog shell.

export const TRANSPORT_COMPANIES_PATH = "/settings/transport-companies";
export const ADD_TRANSPORT_COMPANY_HREF = addHref(TRANSPORT_COMPANIES_PATH);

/** The server sends the same name message (backend master-data/transport-companies.routes.ts). */
export const TRANSPORT_COMPANY_TEXT = {
  nameEmpty: "Enter the transport company name.",
  added: "Transport company added",
  saved: "Transport company saved",
};

// The form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of the Add link.
export const loadTransportCompanyForm = () => import("./transport-companies-form");
const TransportCompanyForm = dynamic(() => loadTransportCompanyForm().then((m) => m.TransportCompanyForm), { loading: DialogBodyLoading });

/**
 * Add (?dialog=add) and Edit (?dialog=edit&id=) on the Transport companies tab; render inside <Suspense>. Save posts
 * or patches, then toasts, closes and reloads the list. Setting an Active company Inactive asks first.
 */
export function TransportCompanyDialogs({ rows }: { rows: TransportCompanyRow[] }) {
  const { open, id, close, saved } = useSettingsDialog(TRANSPORT_COMPANIES_PATH);
  usePreloadWhenIdle(loadTransportCompanyForm);
  const row = open === "edit" ? rows.find((company) => company.id === id) : undefined;
  return (
    <>
      <SettingsDialog open={open === "add"} onClose={close} title="Add transport company" description="Add a new transport company so you can pick it for a road trip.">
        <TransportCompanyForm onCancel={close} onSaved={() => saved(TRANSPORT_COMPANY_TEXT.added)} />
      </SettingsDialog>
      <SettingsDialog open={!!row} onClose={close} title="Edit transport company" description="Change the company’s details, or set it Inactive to stop offering it on new trips.">
        <TransportCompanyForm row={row} onCancel={close} onSaved={() => saved(TRANSPORT_COMPANY_TEXT.saved)} />
      </SettingsDialog>
    </>
  );
}
