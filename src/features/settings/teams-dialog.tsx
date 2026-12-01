"use client";

import dynamic from "next/dynamic";

import { DialogBodyLoading, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import type { TeamRow } from "@/lib/api/types";
import { formatINR, formatNumber } from "@/lib/formatters";

import { type Deletable, SettingsDialog, useSettingsDialog } from "./settings-dialog";

// No reference design: built from the shared dialog in the style of 53_17.4_Add_supplier_(pop-up).jpeg.

export const TEAMS_PATH = "/settings/teams";

// Proposed wording, the same as the API's.
export const TEAM_TEXT = {
  nameEmpty: "Enter the team name.",
  added: "Team added",
  saved: "Team saved",
  deactivate: "An inactive team no longer appears when goods are split in the warehouse. The stock it already holds stays with it.",
};

/** The team as its Delete sees it: the edit dialog's and the table row's. */
export const teamDeletable = (row: TeamRow): Deletable => ({
  path: `/teams/${row.id}`,
  id: row.id,
  name: row.name,
  noun: "team",
  active: row.status === "Active",
  deactivateNote: TEAM_TEXT.deactivate,
  usedBy: "warehouse receipts",
  details: [
    ["Pieces in stock", formatNumber(row.piecesInStock)],
    ["Landed cost of stock", formatINR(row.landedCostOfStockInr)],
  ],
});

// The form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of the Add link.
export const loadTeamForm = () => import("./teams-form");
const TeamForm = dynamic(() => loadTeamForm().then((m) => m.TeamForm), { loading: DialogBodyLoading });

/** Add (?dialog=add) or edit (?dialog=edit&id=) a team; render inside <Suspense>. Saving as Inactive asks first. */
export function TeamDialog({ rows }: { rows: TeamRow[] }) {
  const { open, id, close, saved } = useSettingsDialog(TEAMS_PATH);
  usePreloadWhenIdle(loadTeamForm);
  const row = open === "edit" ? rows.find((team) => team.id === id) : undefined;
  return (
    <SettingsDialog
      open={open === "add" || !!row}
      onClose={close}
      title={row ? "Edit team" : "Add team"}
      description={row ? "Change the team name or status." : "Add a team so goods can be split to it when they reach the warehouse."}
    >
      <TeamForm key={row?.id ?? "add"} row={row} onCancel={close} onSaved={() => saved(row ? TEAM_TEXT.saved : TEAM_TEXT.added)} />
    </SettingsDialog>
  );
}
