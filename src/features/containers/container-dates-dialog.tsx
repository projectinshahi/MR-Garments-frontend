"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { ContainerDetail, UpdateContainerResponse } from "@/lib/api/types";
import { handleApiError, notifyError } from "@/lib/feedback";

import { containerDatesSchema } from "./container-forms";
import { actionFields, toUpdateBody, type ContainerAction, type ContainerDatesValues } from "./containers-logic";

// The status and date form of the container page (CON-5), in the dialog there. Loaded on demand, so the container page
// downloads zod and react-hook-form only when someone can change the container.

const SUBMIT: Record<ContainerAction, string> = { sail: "Mark as sailed", arrive: "Mark as arrived", eta: "Save ETA", dates: "Save dates" };
const fieldClass = "gap-[5px]";
const labelClass = "gap-0.5 text-[12.5px] leading-[15px] font-bold text-label";

export function ContainerActionForm({
  action,
  container,
  today,
  onCancel,
  onStale,
  onSaved,
}: {
  action: ContainerAction;
  container: ContainerDetail;
  today: string;
  onCancel: () => void;
  onStale: () => void;
  onSaved: () => void;
}) {
  const fields = actionFields(action);
  const { register, handleSubmit, setError, formState } = useForm<ContainerDatesValues>({
    resolver: zodResolver(containerDatesSchema(action, container, today)),
    defaultValues: { sailedOn: container.sailedOn ?? "", eta: container.eta },
  });
  const { errors, isSubmitting } = formState;

  const save = handleSubmit(async (values) => {
    const body = toUpdateBody(action, values, container);
    if (Object.keys(body).length === 0) {
      onCancel(); // Nothing changed.
      return;
    }
    try {
      await apiClient.patch<UpdateContainerResponse>(`/containers/${container.id}`, body);
    } catch (error) {
      const stale = error instanceof ApiError && error.status === 409 && !error.fields;
      // 409 container_arrived / invalid_status_change (no fields) are toasted by handleApiError; field messages go
      // under their field, or into a toast when this dialog has no such field.
      Object.entries(handleApiError(error) ?? {}).forEach(([key, message], index) => {
        const field = fields.find((name) => name === key);
        if (field) setError(field, { type: "server", message }, { shouldFocus: index === 0 });
        else notifyError(message);
      });
      if (stale) onStale();
      return;
    }
    onSaved();
  });

  return (
    <form noValidate onSubmit={save} className="mt-[14px]">
      {fields.length ? (
        <div className="grid gap-x-4 gap-y-[14px] sm:grid-cols-2">
          {fields.includes("sailedOn") ? (
            <Field className={fieldClass} data-invalid={!!errors.sailedOn}>
              <FieldLabel htmlFor="container-sailed-on" className={labelClass}>
                Sailing date
              </FieldLabel>
              <Input
                id="container-sailed-on"
                type="date"
                size="sm"
                min={container.loadedOn ?? undefined}
                max={today}
                aria-invalid={!!errors.sailedOn}
                {...register("sailedOn")}
              />
              <FieldError errors={[errors.sailedOn]} />
            </Field>
          ) : null}
          <Field className={fieldClass} data-invalid={!!errors.eta}>
            <FieldLabel htmlFor="container-eta" className={labelClass}>
              Expected arrival in India (ETA)
            </FieldLabel>
            <Input id="container-eta" type="date" size="sm" aria-invalid={!!errors.eta} {...register("eta")} />
            <FieldError errors={[errors.eta]} />
          </Field>
        </div>
      ) : null}
      <DialogFooter className="mt-5 pt-4">
        <Button type="button" variant="outline" className="h-[42px] border-input px-[17px]" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="h-[42px] px-[17px]" disabled={isSubmitting}>
          {SUBMIT[action]}
        </Button>
      </DialogFooter>
    </form>
  );
}
