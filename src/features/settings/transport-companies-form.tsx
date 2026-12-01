"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { NativeSelect, RequiredMark } from "@/components/shared/form";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import type { CreateTransportCompanyBody, TransportCompanyResponse, TransportCompanyRow, UpdateTransportCompanyBody } from "@/lib/api/types";
import { cn } from "@/lib/utils";

import { DeactivateConfirm, fieldClass, labelClass, setApiErrors, SettingsDialogFooter } from "./settings-dialog";
import { DEACTIVATE_NOTE, TRANSPORT_COMPANY_TEXT, transportCompanyDeletable } from "./transport-companies-dialog";

const schema = z.object({
  name: z.string().trim().min(1, TRANSPORT_COMPANY_TEXT.nameEmpty),
  contactPerson: z.string().trim(),
  phone: z.string().trim(),
  status: z.enum(["Active", "Inactive"]),
});
type TransportCompanyDraft = z.infer<typeof schema>;

const EMPTY: TransportCompanyDraft = { name: "", contactPerson: "", phone: "", status: "Active" };

export function TransportCompanyForm({ row, onCancel, onSaved }: { row?: TransportCompanyRow; onCancel: () => void; onSaved: () => void }) {
  // The row this form opened with: the URL loses its id while the dialog fades out after a save.
  const [editing] = useState(row);
  const [deactivating, setDeactivating] = useState<TransportCompanyDraft | null>(null);
  const { register, handleSubmit, setError, formState } = useForm({ resolver: zodResolver(schema), defaultValues: editing ?? EMPTY });
  const { errors } = formState;

  async function save({ name, contactPerson, phone, status }: TransportCompanyDraft) {
    try {
      if (editing) {
        const body: UpdateTransportCompanyBody = { name, contactPerson, phone, status };
        await apiClient.patch<TransportCompanyResponse>(`/transport-companies/${editing.id}`, body);
      } else {
        const body: CreateTransportCompanyBody = { name, contactPerson, phone };
        await apiClient.post<TransportCompanyResponse>("/transport-companies", body);
      }
    } catch (error) {
      setApiErrors(error, setError);
      return;
    }
    onSaved();
  }

  const submit = handleSubmit((values) => (editing?.status === "Active" && values.status === "Inactive" ? setDeactivating(values) : save(values)));

  return (
    <form noValidate onSubmit={submit} className="mt-[14px]">
      <div className="grid gap-x-4 gap-y-[14px] sm:grid-cols-3">
        <Field className={cn(fieldClass, "sm:col-span-3")} data-invalid={!!errors.name}>
          <FieldLabel htmlFor="transport-company-name" className={labelClass}>
            Transport company name <RequiredMark />
          </FieldLabel>
          <Input id="transport-company-name" required aria-invalid={!!errors.name} size="sm" {...register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field className={fieldClass} data-invalid={!!errors.contactPerson}>
          <FieldLabel htmlFor="transport-company-contact" className={labelClass}>
            Contact person
          </FieldLabel>
          <Input id="transport-company-contact" aria-invalid={!!errors.contactPerson} size="sm" {...register("contactPerson")} />
          <FieldError errors={[errors.contactPerson]} />
        </Field>
        <Field className={fieldClass} data-invalid={!!errors.phone}>
          <FieldLabel htmlFor="transport-company-phone" className={labelClass}>
            Phone
          </FieldLabel>
          <Input id="transport-company-phone" type="tel" aria-invalid={!!errors.phone} size="sm" {...register("phone")} />
          <FieldError errors={[errors.phone]} />
        </Field>
        {editing ? (
          <Field className={fieldClass} data-invalid={!!errors.status}>
            <FieldLabel htmlFor="transport-company-status" className={labelClass}>
              Status
            </FieldLabel>
            <NativeSelect size="sm" id="transport-company-status" aria-invalid={!!errors.status} {...register("status")}>
              <option>Active</option>
              <option>Inactive</option>
            </NativeSelect>
            <FieldError errors={[errors.status]} />
          </Field>
        ) : null}
      </div>
      <SettingsDialogFooter
        onCancel={onCancel}
        submitLabel="Save transport company"
        submitting={formState.isSubmitting}
        remove={
          editing && transportCompanyDeletable(editing)
        }
      />
      {editing ? (
        <DeactivateConfirm
          open={!!deactivating}
          name={editing.name}
          noun="transport company"
          note={DEACTIVATE_NOTE}
          onConfirm={async () => {
            if (deactivating) await save(deactivating);
            setDeactivating(null);
          }}
          onCancel={() => setDeactivating(null)}
        />
      ) : null}
    </form>
  );
}
