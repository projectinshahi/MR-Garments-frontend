"use client";

import dynamic from "next/dynamic";

import { DialogBodyLoading, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import type { CurrencyInfo, SupplierRow } from "@/lib/api/types";
import { currencyTitle, formatNumber } from "@/lib/formatters";

import { addHref, type Deletable, orDash, SettingsDialog, useSettingsDialog } from "./settings-dialog";
import { exchangeRateText, suggestSupplierCode } from "./settings-logic";
import type { SupplierDraft } from "./supplier-form";

const PATH = "/settings/suppliers";
export const ADD_SUPPLIER_HREF = addHref(PATH);
export const SUPPLIER_SAVED = "Supplier saved";
export const DEACTIVATE_NOTE = "It won't appear when a new order is created. Orders that already use it keep it.";

/** The supplier as its Delete sees it: the edit dialog's and the table row's. */
export const supplierDeletable = (row: SupplierRow): Deletable => ({
  path: `/suppliers/${row.id}`,
  id: row.id,
  name: row.name,
  noun: "supplier",
  active: row.status === "Active",
  deactivateNote: DEACTIVATE_NOTE,
  usedBy: "orders",
  details: [
    ["Supplier code", orDash(row.code)],
    ["Contact person", orDash(row.contactPerson)],
    ["Phone", orDash(row.phone)],
    ["Country", orDash(row.country)],
    ["City", orDash(row.city)],
    ["Currency", currencyTitle(row.currency)],
    ["Exchange rate", exchangeRateText(row.currency, row.exchangeRate)],
    ["Open orders", formatNumber(row.openOrders)],
  ],
});

// The form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of the Add link.
export const loadSupplierForm = () => import("./add-supplier-form");
const SupplierForm = dynamic(() => loadSupplierForm().then((m) => m.SupplierForm), { loading: DialogBodyLoading });

/**
 * Add supplier (53_17.4) at ?dialog=add, Edit supplier at ?dialog=edit&id=<id> (read with useSearchParams, so render
 * it inside <Suspense>), on the Settings tab (`path` /settings/suppliers) or the Suppliers page (/suppliers). Edit is
 * the Add form filled from the list row, plus Status; an id not in the list opens nothing. The × and Cancel remove
 * the parameters. Save posts MD-2 or patches the supplier; on success (K7) it toasts, removes the parameters and
 * reloads the list from the server. The Add form offers the next SUP-nnn code (suggestSupplierCode).
 */
export function SupplierDialog({ draft, suppliers, currencies, path = PATH }: { draft: SupplierDraft; suppliers: SupplierRow[]; currencies: CurrencyInfo[]; path?: string }) {
  const { open, id, close, saved } = useSettingsDialog(path);
  usePreloadWhenIdle(loadSupplierForm);
  const supplier = open === "edit" ? suppliers.find((row) => row.id === id) : undefined;
  return (
    <SettingsDialog
      open={open === "add" || !!supplier}
      onClose={close}
      title={supplier ? "Edit supplier" : "Add supplier"}
      description={supplier ? "Change this supplier's details or status." : "Add a new supplier so you can pick it on an order."}
    >
      {/* Keyed, so moving to another row's URL (back/forward) never saves one row's values over another. */}
      <SupplierForm
        key={supplier?.id ?? "add"}
        draft={{ ...draft, code: draft.code || suggestSupplierCode(suppliers) }}
        supplier={supplier}
        currencies={currencies}
        onCancel={close}
        onSaved={saved}
      />
    </SettingsDialog>
  );
}
