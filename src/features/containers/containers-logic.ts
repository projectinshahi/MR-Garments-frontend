import { addDays, formatISO, parseISO } from "date-fns";

import type { ContainerDetail, ContainerListItem, ContainerOptions, ContainerState, CreateContainerBody, UpdateContainerBody } from "@/lib/api/types";
import type { Tone } from "@/types/domain";

// The form schemas (zod) live in container-forms.ts, so the many pages that only need the statuses or the list logic
// (reports, dashboard, supplier history) don't download zod.
import type { LoadContainerValues, LoadLineValues } from "./container-forms";

export const ALL = "all";

export type ContainerStatus = ContainerState;

/** Status pill wording (24), shared by the list and the detail page. */
export const CONTAINER_STATUS: Record<ContainerStatus, { label: string; tone: Tone }> = {
  loading: { label: "Loading", tone: "warning" },
  sea: { label: "On the sea", tone: "info" },
  arrived: { label: "Arrived, in clearing", tone: "success" },
};

/** A Containers list row, as shown. */
export type ContainerRow = {
  id: string;
  number: string;
  agent: string;
  terms: ContainerListItem["terms"];
  /** `part`: shown as "PO-2037 (part)", an order split across containers. */
  orders: ContainerListItem["orders"];
  bundles: number;
  /** null: not yet ("–"). */
  loadedOn: string | null;
  sailedOn: string | null;
  etaIndia: string;
  /** "Est. 24 Oct" */
  etaEstimated: boolean;
  status: ContainerStatus;
  /** For the report download; "" when not given (or from an older backend). */
  portOfLoading: string;
  portOfArrival: string;
};

/** CON-1 row -> list row. */
export const toContainerRow = (item: ContainerListItem): ContainerRow => ({
  id: item.id,
  number: item.number,
  agent: item.agent.name,
  terms: item.terms,
  orders: item.orders,
  bundles: item.bundles,
  loadedOn: item.loadedOn,
  sailedOn: item.sailedOn,
  etaIndia: item.eta,
  etaEstimated: item.etaEstimated,
  status: item.status,
  portOfLoading: item.portOfLoading ?? "",
  portOfArrival: item.portOfArrival ?? "",
});

/** "active" = every listed container (none is ever finished: clearing isn't built); the others are one status each. */
export type ContainerChip = "active" | ContainerStatus;

export type ContainerFilters = { query: string; agent: string; terms: string; chip: ContainerChip };

/** Client-side list filtering: container or PO search, agent, terms and status chip. */
export function filterContainers(rows: ContainerRow[], { query, agent, terms, chip }: ContainerFilters) {
  const q = query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.number.toLowerCase().includes(q) || r.orders.some((o) => o.po.toLowerCase().includes(q))) &&
      (agent === ALL || r.agent === agent) &&
      (terms === ALL || r.terms === terms) &&
      (chip === "active" || r.status === chip),
  );
}

/** Chip labels with their counts: "Active (6)", "On the way (4)" (at sea), "Loading (1)", "Arrived (1)". */
export function containerChips(rows: ContainerRow[]): { value: ContainerChip; label: string }[] {
  const count = (status: ContainerStatus) => rows.filter((r) => r.status === status).length;
  return [
    { value: "active", label: `Active (${rows.length})` },
    { value: "sea", label: `On the way (${count("sea")})` },
    { value: "loading", label: `Loading (${count("loading")})` },
    { value: "arrived", label: `Arrived (${count("arrived")})` },
  ];
}

/** The four KPI cards. "Arriving this week": at sea with an ETA up to 6 days after today (overdue ones included). */
export function containerKpis(rows: ContainerRow[], today: string) {
  const weekEnd = formatISO(addDays(parseISO(today), 6), { representation: "date" });
  const numbers = (keep: (r: ContainerRow) => boolean) => rows.filter(keep).map((r) => r.number);
  return {
    active: rows.length,
    arrivingThisWeek: numbers((r) => r.status === "sea" && r.etaIndia <= weekEnd),
    loadingNow: numbers((r) => r.status === "loading"),
    arrivedInClearing: numbers((r) => r.status === "arrived"),
  };
}

/** The note under the list, naming a split order when one is listed. */
export function listFootnote(rows: ContainerRow[]) {
  const split = rows.flatMap((r) => r.orders).find((o) => o.part);
  return `An order can be split across containers${split ? ` (${split.po} above)` : ""}, and one container can hold many orders.`;
}

/** Agent filter options: the agents of the listed containers. */
export const agentNames = (rows: ContainerRow[]) => [...new Set(rows.map((r) => r.agent))].sort();

/** Digits typed into a bundles or quantity field ("1,160 pcs" -> 1160); empty counts as 0. */
export const parseCount = (text: string) => Number(text.replace(/\D/g, "")) || 0;

// ---------------------------------------------------------------------------------------------------------------
// Load container form (CON-3)
// ---------------------------------------------------------------------------------------------------------------

export type LoadableLine = ContainerOptions["lines"][number];

/** API field names, in screen order, so 409/422 `fields` land on them (`terms` has no field: it shows under the lines). */
export const LOAD_FIELDS = ["number", "shippingAgentId", "loadedOn", "eta", "lines"] as const;

const and = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : (list[0] ?? ""));
/** The API's wording (backend docs/order-container-terms.md), so the form and CON-3 say the same. */
export const TERMS_TEXT = {
  mixed: (fob: string[], cnf: string[]) =>
    `${and(fob)} ${fob.length === 1 ? "is" : "are"} FOB and ${and(cnf)} ${cnf.length === 1 ? "is" : "are"} CNF: one container holds orders with the same container terms.`,
  missing: (pos: string[]) => `Set the container terms on ${and(pos)} (Edit order) before loading ${pos.length === 1 ? "it" : "them"}.`,
};

/**
 * The container's terms from the orders of the lines being loaded (a quantity above 0): their one terms value, or
 * `mixed` with the POs of each, and the POs without terms. Each PO once, in PO order.
 */
export function loadTerms(lines: { po: string; terms?: "FOB" | "CNF" | null; quantity: string | number }[]) {
  const loading = lines.filter((line) => (typeof line.quantity === "number" ? line.quantity : parseCount(line.quantity)) > 0);
  const pos = (keep: (line: (typeof loading)[number]) => boolean) => [...new Set(loading.filter(keep).map((line) => line.po))].sort();
  const fob = pos((line) => line.terms === "FOB");
  const cnf = pos((line) => line.terms === "CNF");
  const missing = pos((line) => !line.terms);
  const mixed = fob.length > 0 && cnf.length > 0;
  return { terms: mixed ? null : fob.length ? ("FOB" as const) : cnf.length ? ("CNF" as const) : null, mixed, fob, cnf, missing, orders: pos(() => true) };
}

/** An empty form: today as the loading date, every loadable line at 0 (not loaded). The terms come from the orders. */
export const toLoadValues = (lines: LoadableLine[], today: string): LoadContainerValues => ({
  number: "",
  shippingAgentId: "",
  portOfLoading: "",
  portOfArrival: "",
  loadedOn: today,
  sailedOn: "",
  eta: "",
  lines: lines.map((line) => ({ ...line, bundles: "", quantity: "" })),
});

/** The CON-3 body: only lines with a quantity. */
export const toContainerBody = ({ lines, sailedOn, ...values }: LoadContainerValues): CreateContainerBody => ({
  number: values.number.trim(),
  shippingAgentId: values.shippingAgentId,
  // The orders' terms: the API takes them from the orders anyway; sent so an older backend gets them too.
  ...(loadTerms(lines).terms ? { terms: loadTerms(lines).terms! } : {}),
  portOfLoading: values.portOfLoading.trim(),
  portOfArrival: values.portOfArrival.trim(),
  loadedOn: values.loadedOn,
  sailedOn: sailedOn || null,
  eta: values.eta,
  lines: lines
    .map((line) => ({ orderLineId: line.orderLineId, bundles: parseCount(line.bundles), quantity: parseCount(line.quantity) }))
    .filter((line) => line.quantity > 0),
});

/** "Contents at a glance": distinct orders, item lines and total bundles of the lines being loaded. */
export function contents(lines: { po: string; bundles: number; quantity: number }[]) {
  const loading = lines.filter((l) => l.quantity > 0);
  return {
    orders: new Set(loading.map((l) => l.po)).size,
    lines: loading.length,
    bundles: loading.reduce((sum, l) => sum + l.bundles, 0),
  };
}

/** "Where each order is loaded": per line loaded, everything loaded so far (with this container) against received. */
export function lineLoads(lines: (Omit<LoadLineValues, "bundles" | "quantity"> & { quantity: number })[]) {
  return lines
    .filter((l) => l.quantity > 0)
    .map((l) => {
      const loaded = l.loaded + l.quantity;
      return { orderLineId: l.orderLineId, title: `${l.po} · ${l.item}`, loaded, received: l.received, rest: l.received - loaded, unit: l.unit };
    });
}

// ---------------------------------------------------------------------------------------------------------------
// Container detail: status and date changes (CON-5)
// ---------------------------------------------------------------------------------------------------------------

/** sail: loading -> sea; arrive: sea -> arrived; eta / dates: correct the ETA (and, at sea, the sailing date). */
export type ContainerAction = "sail" | "arrive" | "eta" | "dates";

export const ACTION_LABEL: Record<ContainerAction, string> = {
  sail: "Mark as sailed",
  arrive: "Mark as arrived",
  eta: "Change ETA",
  dates: "Change dates",
};

/** Forward only, and nothing once arrived (approved rules). */
export const containerActions = (status: ContainerStatus): ContainerAction[] =>
  status === "loading" ? ["sail", "eta"] : status === "sea" ? ["arrive", "dates"] : [];

/** The date fields each action asks for. */
export const actionFields = (action: ContainerAction): ("sailedOn" | "eta")[] =>
  action === "arrive" ? [] : action === "eta" ? ["eta"] : ["sailedOn", "eta"];

// Proposed wording, the same text the API sends (container-detail.routes.ts).
export const DATE_MESSAGES = {
  sailedOnNeeded: "Enter the sailing date.",
  sailedBeforeLoading: "The sailing date can't be before the loading date.",
  sailedFuture: "The sailing date can't be after today.",
  etaNeeded: "Enter the ETA.",
  etaBeforeLoading: "The ETA can't be before the loading date.",
  etaBeforeSailing: "The ETA can't be before the sailing date.",
};

export type ContainerDatesValues = { sailedOn: string; eta: string };

/** The CON-5 body: the status change, plus only the dates that differ from the saved ones (sail always sends its date). */
export function toUpdateBody(action: ContainerAction, values: ContainerDatesValues, container: Pick<ContainerDetail, "sailedOn" | "eta">) {
  const body: UpdateContainerBody = action === "sail" ? { status: "sea" } : action === "arrive" ? { status: "arrived" } : {};
  const fields = actionFields(action);
  if (fields.includes("sailedOn") && (action === "sail" || values.sailedOn !== container.sailedOn)) body.sailedOn = values.sailedOn;
  if (fields.includes("eta") && values.eta !== container.eta) body.eta = values.eta;
  return body;
}
