"use client";

import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { ledgerHref } from "@/features/supplier-ledger/ledger-logic";
import { rowActionClass } from "@/features/orders/delete-order";
import type { CurrencyInfo, SupplierRow } from "@/lib/api/types";
import { currencySymbol } from "@/lib/formatters";

import { ADD_SUPPLIER_HREF, loadSupplierForm, supplierDeletable, SupplierDialog } from "./add-supplier-dialog";
import { DialogLink } from "./settings-dialog";
import { actionClass, bold, contactSearch, right, SettingsList, type SettingsReport, textColumns } from "./settings-list";
import { exchangeRateText, type SupplierDraft } from "./settings-logic";

const supplierColumns: ColumnDef<SupplierRow>[] = [
  { accessorKey: "name", header: "Supplier", meta: bold },
  { accessorKey: "contactPerson", header: "Contact person" },
  { accessorKey: "phone", header: "Phone" },
  { accessorKey: "city", header: "City" },
  { accessorKey: "currency", header: "Currency", cell: ({ row }) => currencySymbol(row.original.currency) },
  { accessorKey: "exchangeRate", header: "Exchange rate", meta: right, cell: ({ row }) => exchangeRateText(row.original.currency, row.original.exchangeRate) },
  { accessorKey: "openOrders", header: "Open orders", meta: right },
];

/** The supplier's ledger (unified supplier ledger, D14): a text action before Edit, as Edit is drawn. */
const depositsLink = (row: SupplierRow) => (
  <Link href={ledgerHref(row.id)} aria-label={`Ledger of ${row.name}`} className={rowActionClass}>
    Ledger
  </Link>
);

const report: SettingsReport<SupplierRow> = {
  title: "Suppliers (settings)",
  slug: "settings-suppliers",
  columns: [
    ...textColumns("Supplier code", "Supplier", "Contact person", "Phone", "Email", "City", "Country", "Currency"),
    { header: "Exchange rate (INR per 1)", rate: true },
    ...textColumns("Open orders", "Status"),
  ],
  row: (r) => [r.code || null, r.name, r.contactPerson || null, r.phone || null, r.email || null, r.city || null, r.country || null, r.currency, r.exchangeRate, r.openOrders, r.status],
  notes: ["Exchange rate: the supplier's rate now, used by new orders and deposits; each order and deposit keeps the rate saved on it."],
};

/** 40_15.1_Suppliers.jpeg, plus the Add supplier dialog (53_17.4) at ?dialog=add and Edit supplier at ?dialog=edit&id=. */
export function SuppliersScreen({ suppliers, draft, currencies }: { suppliers: SupplierRow[]; draft: SupplierDraft; currencies: CurrencyInfo[] }) {
  return (
    <>
      <SettingsList
        path="/settings/suppliers"
        rows={suppliers}
        columns={supplierColumns}
        searchText={contactSearch}
        noun="suppliers"
        report={report}
        deletable={supplierDeletable}
        extraActions={depositsLink}
        footnote="Suppliers appear in the dropdown when a new order is created."
        action={
          <Button asChild size="header" className={actionClass}>
            <DialogLink href={ADD_SUPPLIER_HREF} preload={loadSupplierForm}>
              + Add supplier
            </DialogLink>
          </Button>
        }
      />
      <Suspense fallback={null}>
        <SupplierDialog draft={draft} suppliers={suppliers} currencies={currencies} />
      </Suspense>
    </>
  );
}
