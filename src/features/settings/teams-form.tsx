"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { NativeSelect, RequiredMark } from "@/components/shared/form";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import type { CreateTeamBody, TeamResponse, TeamRow, UpdateTeamBody } from "@/lib/api/types";
import { cn } from "@/lib/utils";

import { DeactivateConfirm, fieldClass, labelClass, setApiErrors, SettingsDialogFooter } from "./settings-dialog";
import { TEAM_TEXT, teamDeletable } from "./teams-dialog";

const teamSchema = z.object({ name: z.string().trim().min(1, TEAM_TEXT.nameEmpty), status: z.enum(["Active", "Inactive"]) });
type TeamValues = z.infer<typeof teamSchema>;

export function TeamForm({ row, onCancel, onSaved }: { row?: TeamRow; onCancel: () => void; onSaved: () => void }) {
  const { register, handleSubmit, setError, formState } = useForm<TeamValues>({
    resolver: zodResolver(teamSchema),
    defaultValues: row ?? { name: "", status: "Active" },
  });
  const { errors, isSubmitting } = formState;
  // The values waiting for the deactivation to be confirmed.
  const [confirming, setConfirming] = useState<TeamValues | null>(null);

  async function save({ name, status }: TeamValues) {
    try {
      if (row) await apiClient.patch<TeamResponse>(`/teams/${row.id}`, { name, status } satisfies UpdateTeamBody);
      else await apiClient.post<TeamResponse>("/teams", { name } satisfies CreateTeamBody);
    } catch (error) {
      setApiErrors(error, setError);
      return;
    }
    onSaved();
  }

  const submit = (values: TeamValues) => (row?.status === "Active" && values.status === "Inactive" ? setConfirming(values) : save(values));

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className="mt-[14px]">
      <div className="grid gap-x-4 gap-y-[14px] sm:grid-cols-3">
        <Field className={cn(fieldClass, "sm:col-span-3")} data-invalid={!!errors.name}>
          <FieldLabel htmlFor="team-name" className={labelClass}>
            Team name <RequiredMark />
          </FieldLabel>
          <Input id="team-name" required aria-invalid={!!errors.name} size="sm" {...register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>
        {row ? (
          <Field className={fieldClass} data-invalid={!!errors.status}>
            <FieldLabel htmlFor="team-status" className={labelClass}>
              Status
            </FieldLabel>
            <NativeSelect size="sm" id="team-status" aria-invalid={!!errors.status} {...register("status")}>
              <option>Active</option>
              <option>Inactive</option>
            </NativeSelect>
            <FieldError errors={[errors.status]} />
          </Field>
        ) : null}
      </div>
      <SettingsDialogFooter
        onCancel={onCancel}
        submitLabel="Save team"
        submitting={isSubmitting}
        remove={row && teamDeletable(row)}
      />
      <DeactivateConfirm
        open={!!confirming}
        name={row?.name ?? ""}
        noun="team"
        note={TEAM_TEXT.deactivate}
        onConfirm={async () => {
          await save(confirming!);
          setConfirming(null);
        }}
        onCancel={() => setConfirming(null)}
      />
    </form>
  );
}
