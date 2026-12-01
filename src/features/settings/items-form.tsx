"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { NativeSelect, RequiredMark } from "@/components/shared/form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import type { ItemResponse, ItemRow, UnitRow } from "@/lib/api/types";
import { cn } from "@/lib/utils";

import { DeactivateConfirm, fieldClass, labelClass, setApiErrors, SettingsDialogFooter } from "./settings-dialog";
import { DEACTIVATE_NOTE, itemDeletable, MESSAGES, SUCCESS } from "./items-dialog";

const M = MESSAGES;

/** What the inputs hold, checked as the API checks it, out as the POST/PATCH body. */
export const itemSchema = z
  .object({
    name: z.string().trim().min(1, M.name).max(200, M.nameTooLong),
    // A unit's name (Settings, Units). Undefined while the unit is locked (the item is on an order), so the edit doesn't send it.
    countedIn: z.string().min(1, M.countedIn).optional(),
    // The default rate per unit on a new order: blank for none, else 0 or more to 2 decimals ("1,250.50" is fine).
    price: z
      .string()
      .trim()
      .refine((text) => text === "" || /^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(text), M.price),
    status: z.enum(["Active", "Inactive"]),
  })
  .transform(({ price, ...values }) => ({ ...values, price: price === "" ? null : Number(price.replace(/,/g, "")) }));
type ItemInput = z.input<typeof itemSchema>;
type ItemValues = z.output<typeof itemSchema>;

const toInput = (row?: ItemRow): ItemInput => ({
  name: row?.name ?? "",
  countedIn: row?.countedIn ?? "",
  price: row?.price == null ? "" : String(row.price),
  status: row?.status ?? "Active",
});

export function ItemForm({ row, units, onCancel, onSaved }: { row?: ItemRow; units: UnitRow[]; onCancel: () => void; onSaved: (message: string) => void }) {
  // The unit can't change once the item is on an order (409 item_in_use).
  const locked = !!row && row.usedInOrders.length > 0;
  // The active units, plus the item's own when it has since been deactivated, so the edit still shows it.
  const choices = [...new Set([...units.filter((unit) => unit.status === "Active").map((unit) => unit.name), ...(row ? [row.countedIn] : [])])];
  const { register, handleSubmit, setError, formState } = useForm<ItemInput, unknown, ItemValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: toInput(row),
  });
  const { errors } = formState;
  // A save that deactivates the item, waiting for the confirmation.
  const [deactivating, setDeactivating] = useState<ItemValues | null>(null);

  async function send({ status, ...item }: ItemValues) {
    try {
      // New items start Active: the API's create body has no status.
      if (row) await apiClient.patch<ItemResponse>(`/items/${row.id}`, { ...item, status });
      else await apiClient.post<ItemResponse>("/items", item);
    } catch (error) {
      setApiErrors(error, setError);
      return;
    }
    onSaved(row ? SUCCESS.itemSaved : SUCCESS.itemAdded);
  }

  async function save(values: ItemValues) {
    if (row?.status === "Active" && values.status === "Inactive") setDeactivating(values);
    else await send(values);
  }

  return (
    <form noValidate onSubmit={handleSubmit(save)} className="mt-[14px]">
      <div className="grid gap-x-4 gap-y-[14px] sm:grid-cols-3">
        <Field className={cn(fieldClass, "sm:col-span-2")} data-invalid={!!errors.name}>
          <FieldLabel htmlFor="item-name" className={labelClass}>
            Item name <RequiredMark />
          </FieldLabel>
          <Input id="item-name" required maxLength={200} aria-invalid={!!errors.name} size="sm" {...register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field className={fieldClass} data-invalid={!!errors.countedIn}>
          <FieldLabel htmlFor="item-counted-in" className={labelClass}>
            Counted in <RequiredMark />
          </FieldLabel>
          <NativeSelect
            size="sm"
            id="item-counted-in"
            required
            aria-invalid={!!errors.countedIn}
            aria-describedby={locked ? "item-counted-in-hint" : undefined}
            {...register("countedIn", { disabled: locked })}
          >
            {row ? null : <option value="">Select unit</option>}
            {choices.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </NativeSelect>
          {locked ? (
            <FieldDescription id="item-counted-in-hint" className="text-[12.5px] leading-4">
              On an order, so it can&apos;t change.
            </FieldDescription>
          ) : null}
          <FieldError errors={[errors.countedIn]} />
        </Field>
        <Field className={fieldClass} data-invalid={!!errors.price}>
          <FieldLabel htmlFor="item-price" className={labelClass}>
            Item price
          </FieldLabel>
          <Input id="item-price" inputMode="decimal" placeholder="0.00" aria-invalid={!!errors.price} aria-describedby="item-price-hint" size="sm" {...register("price")} />
          <FieldDescription id="item-price-hint" className="text-[12.5px] leading-4">
            Fills the rate on a new order, in the order&apos;s currency; leave empty if none.
          </FieldDescription>
          <FieldError errors={[errors.price]} />
        </Field>
        {row ? (
          <Field className={fieldClass} data-invalid={!!errors.status}>
            <FieldLabel htmlFor="item-status" className={labelClass}>
              Status
            </FieldLabel>
            <NativeSelect size="sm" id="item-status" aria-invalid={!!errors.status} {...register("status")}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </NativeSelect>
            <FieldError errors={[errors.status]} />
          </Field>
        ) : null}
      </div>
      <SettingsDialogFooter
        onCancel={onCancel}
        submitLabel="Save item"
        submitting={formState.isSubmitting}
        remove={row && itemDeletable(row)}
      />
      <DeactivateConfirm
        open={!!deactivating}
        name={row?.name ?? ""}
        noun="item"
        note={DEACTIVATE_NOTE}
        onConfirm={async () => {
          if (deactivating) await send(deactivating);
          setDeactivating(null);
        }}
        onCancel={() => setDeactivating(null)}
      />
    </form>
  );
}
