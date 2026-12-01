"use client";

import dynamic from "next/dynamic";

import { DialogBodyLoading, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import type { ClearingAgentRow } from "@/lib/api/types";
import { formatNumber } from "@/lib/formatters";

import { addHref, type Deletable, orDash, SettingsDialog, useSettingsDialog } from "./settings-dialog";

export const DEACTIVATE_NOTE = "It won’t be offered on new clearings. Clearings that already use it keep it.";

/** The clearing agent as its Delete sees it: the edit dialog's and the table row's. */
export const clearingAgentDeletable = (row: ClearingAgentRow): Deletable => ({
  path: `/clearing-agents/${row.id}`,
  id: row.id,
  name: row.name,
  noun: "clearing agent",
  active: row.status === "Active",
  deactivateNote: DEACTIVATE_NOTE,
  usedBy: "container clearings",
  details: [
    ["Contact person", orDash(row.contactPerson)],
    ["Phone", orDash(row.phone)],
    ["Port", orDash(row.port)],
    ["Containers cleared", formatNumber(row.containersCleared)],
  ],
});

// No reference design: built from the Add supplier dialog (53_17.4) and the shared Settings dialog shell.

export const CLEARING_AGENTS_PATH = "/settings/clearing-agents";
export const ADD_CLEARING_AGENT_HREF = addHref(CLEARING_AGENTS_PATH);

/** The server sends the same name message (backend master-data/clearing-agents.routes.ts). */
export const CLEARING_AGENT_TEXT = {
  nameEmpty: "Enter the clearing agent name.",
  added: "Clearing agent added",
  saved: "Clearing agent saved",
};

// The form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of the Add link.
export const loadClearingAgentForm = () => import("./clearing-agents-form");
const ClearingAgentForm = dynamic(() => loadClearingAgentForm().then((m) => m.ClearingAgentForm), { loading: DialogBodyLoading });

/**
 * Add (?dialog=add) and Edit (?dialog=edit&id=) on the Clearing agents tab; render inside <Suspense>. Save posts or
 * patches, then toasts, closes and reloads the list. Setting an Active agent Inactive asks first.
 */
export function ClearingAgentDialogs({ rows }: { rows: ClearingAgentRow[] }) {
  const { open, id, close, saved } = useSettingsDialog(CLEARING_AGENTS_PATH);
  usePreloadWhenIdle(loadClearingAgentForm);
  const row = open === "edit" ? rows.find((agent) => agent.id === id) : undefined;
  return (
    <>
      <SettingsDialog open={open === "add"} onClose={close} title="Add clearing agent" description="Add a new clearing agent so you can pick it on a clearing.">
        <ClearingAgentForm onCancel={close} onSaved={() => saved(CLEARING_AGENT_TEXT.added)} />
      </SettingsDialog>
      <SettingsDialog open={!!row} onClose={close} title="Edit clearing agent" description="Change the agent’s details, or set it Inactive to stop offering it on new clearings.">
        <ClearingAgentForm row={row} onCancel={close} onSaved={() => saved(CLEARING_AGENT_TEXT.saved)} />
      </SettingsDialog>
    </>
  );
}
