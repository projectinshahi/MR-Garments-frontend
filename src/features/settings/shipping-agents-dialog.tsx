"use client";

import dynamic from "next/dynamic";

import { DialogBodyLoading, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import type { ShippingAgentRow } from "@/lib/api/types";
import { formatNumber } from "@/lib/formatters";

import { addHref, type Deletable, orDash, SettingsDialog, useSettingsDialog } from "./settings-dialog";

export const DEACTIVATE_NOTE = "It won't appear when a container is loaded. Containers that already use it keep it.";

/** The shipping agent as its Delete sees it: the edit dialog's and the table row's. */
export const shippingAgentDeletable = (row: ShippingAgentRow): Deletable => ({
  path: `/shipping-agents/${row.id}`,
  id: row.id,
  name: row.name,
  noun: "shipping agent",
  active: row.status === "Active",
  deactivateNote: DEACTIVATE_NOTE,
  usedBy: "containers or agent payments",
  details: [
    ["Contact person", orDash(row.contactPerson)],
    ["Phone", orDash(row.phone)],
    ["Office city", orDash(row.officeCity)],
    ["Active containers", formatNumber(row.activeContainers)],
  ],
});

const PATH = "/settings/shipping-agents";
export const ADD_SHIPPING_AGENT_HREF = addHref(PATH);
export const SHIPPING_AGENT_ADDED = "Shipping agent added";
export const SHIPPING_AGENT_SAVED = "Shipping agent saved";

// The form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of the Add link.
export const loadShippingAgentForm = () => import("./shipping-agents-form");
const ShippingAgentForm = dynamic(() => loadShippingAgentForm().then((m) => m.ShippingAgentForm), { loading: DialogBodyLoading });

/**
 * Add shipping agent at ?dialog=add, Edit shipping agent at ?dialog=edit&id=<id> (read with useSearchParams, so render
 * it inside <Suspense>). No reference draws it: it follows Add supplier (53_17.4), with Status on edit only; an id not
 * in the list opens nothing. Save posts or patches the agent, toasts, closes and reloads the list from the server.
 */
export function ShippingAgentDialog({ agents }: { agents: ShippingAgentRow[] }) {
  const { open, id, close, saved } = useSettingsDialog(PATH);
  usePreloadWhenIdle(loadShippingAgentForm);
  const agent = open === "edit" ? agents.find((row) => row.id === id) : undefined;
  return (
    <SettingsDialog
      open={open === "add" || !!agent}
      onClose={close}
      title={agent ? "Edit shipping agent" : "Add shipping agent"}
      description={agent ? "Change this shipping agent's details or status." : "Add a shipping agent so you can pick it on a container."}
    >
      {/* Keyed, so moving to another row's URL (back/forward) never saves one row's values over another. */}
      <ShippingAgentForm key={agent?.id ?? "add"} agent={agent} onCancel={close} onSaved={saved} />
    </SettingsDialog>
  );
}
