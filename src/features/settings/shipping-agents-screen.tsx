"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import type { ShippingAgentRow } from "@/lib/api/types";

import { actionClass, bold, contactSearch, right, SettingsList, type SettingsReport, textColumns } from "./settings-list";
import { DialogLink } from "./settings-dialog";
import { ADD_SHIPPING_AGENT_HREF, loadShippingAgentForm, shippingAgentDeletable, ShippingAgentDialog } from "./shipping-agents-dialog";

const shippingColumns: ColumnDef<ShippingAgentRow>[] = [
  { accessorKey: "name", header: "Shipping agent", meta: bold },
  { accessorKey: "contactPerson", header: "Contact person" },
  { accessorKey: "phone", header: "Phone" },
  { accessorKey: "officeCity", header: "Office city" },
  { accessorKey: "activeContainers", header: "Active containers", meta: right },
];

const report: SettingsReport<ShippingAgentRow> = {
  title: "Shipping agents",
  slug: "shipping-agents",
  columns: textColumns("Shipping agent", "Contact person", "Phone", "Office city", "Active containers", "Status"),
  row: (r) => [r.name, r.contactPerson || null, r.phone || null, r.officeCity || null, r.activeContainers, r.status],
};

/** 41_15.2_Shipping_agents.jpeg, plus the Add and Edit shipping agent dialog at ?dialog=add and ?dialog=edit&id=. */
export function ShippingAgentsScreen({ rows }: { rows: ShippingAgentRow[] }) {
  return (
    <>
      <SettingsList
        path="/settings/shipping-agents"
        rows={rows}
        columns={shippingColumns}
        searchText={contactSearch}
        noun="shipping agents"
        report={report}
        deletable={shippingAgentDeletable}
        footnote="The shipping agent looks after the container from China to the Indian port. The agent does not log in."
        action={
          <Button asChild size="header" className={actionClass}>
            <DialogLink href={ADD_SHIPPING_AGENT_HREF} preload={loadShippingAgentForm}>
              + Add shipping agent
            </DialogLink>
          </Button>
        }
      />
      <Suspense fallback={null}>
        <ShippingAgentDialog agents={rows} />
      </Suspense>
    </>
  );
}
