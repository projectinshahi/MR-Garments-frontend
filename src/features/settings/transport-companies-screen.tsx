"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import type { TransportCompanyRow } from "@/lib/api/types";

import { actionClass, bold, contactSearch, right, SettingsList, type SettingsReport, textColumns } from "./settings-list";
import { DialogLink } from "./settings-dialog";
import { ADD_TRANSPORT_COMPANY_HREF, loadTransportCompanyForm, TRANSPORT_COMPANIES_PATH, TransportCompanyDialogs, transportCompanyDeletable } from "./transport-companies-dialog";

// As drawn in 43: the phone column is right-aligned and "Trips so far" left-aligned.
const transportColumns: ColumnDef<TransportCompanyRow>[] = [
  { accessorKey: "name", header: "Transport company", meta: bold },
  { accessorKey: "contactPerson", header: "Contact person" },
  { accessorKey: "phone", header: "Phone", meta: right },
  { accessorKey: "tripsSoFar", header: "Trips so far" },
];

const report: SettingsReport<TransportCompanyRow> = {
  title: "Transport companies",
  slug: "transport-companies",
  columns: textColumns("Transport company", "Contact person", "Phone", "Trips so far", "Status"),
  row: (r) => [r.name, r.contactPerson || null, r.phone || null, r.tripsSoFar, r.status],
};

/** 43_15.4_Transport_companies.jpeg, plus the Add and Edit dialogs (no reference) at ?dialog=add and ?dialog=edit&id=. */
export function TransportCompaniesScreen({ rows }: { rows: TransportCompanyRow[] }) {
  return (
    <>
      <SettingsList
        path={TRANSPORT_COMPANIES_PATH}
        rows={rows}
        columns={transportColumns}
        searchText={contactSearch}
        noun="transport companies"
        report={report}
        deletable={transportCompanyDeletable}
        footnote="Transport companies do not log in."
        action={
          <Button asChild size="header" className={actionClass}>
            <DialogLink href={ADD_TRANSPORT_COMPANY_HREF} preload={loadTransportCompanyForm}>
              + Add transport company
            </DialogLink>
          </Button>
        }
      />
      <Suspense fallback={null}>
        <TransportCompanyDialogs rows={rows} />
      </Suspense>
    </>
  );
}
