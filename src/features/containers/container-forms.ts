import { z } from "zod";

import type { ContainerDetail } from "@/lib/api/types";
import { formatQty } from "@/lib/formatters";

import { actionFields, type ContainerAction, DATE_MESSAGES, loadTerms, parseCount, TERMS_TEXT } from "./containers-logic";

// The container forms' rules (zod): Load container (CON-3) and the container page's status and date changes (CON-5).
// Kept apart from containers-logic.ts so only these two form screens download zod.

const lineSchema = z.object({
  orderLineId: z.string(),
  po: z.string(),
  /** The line's order's container terms (CON-2): the container takes them; null (or absent) when not set. */
  terms: z.enum(["FOB", "CNF"]).nullish(),
  item: z.string(),
  unit: z.string(),
  received: z.number(),
  loaded: z.number(),
  bundles: z.string(),
  quantity: z.string(),
});
export type LoadLineValues = z.infer<typeof lineSchema>;

// Proposed wording: no approved messages exist for this form yet. The API checks the same rules (and uniqueness).
export const loadContainerSchema = z
  .object({
    number: z.string().trim().min(1, "Enter the container number."),
    shippingAgentId: z.string().min(1, "Choose a shipping agent."),
    portOfLoading: z.string(),
    portOfArrival: z.string(),
    loadedOn: z.string().min(1, "Enter the loading date."),
    sailedOn: z.string(),
    eta: z.string().min(1, "Enter the expected arrival date."),
    lines: z.array(lineSchema),
  })
  .superRefine((values, ctx) => {
    if (values.loadedOn && values.eta && values.eta < values.loadedOn)
      ctx.addIssue({ code: "custom", path: ["eta"], message: "The ETA can't be before the loading date." });
    values.lines.forEach((line, i) => {
      const left = line.received - line.loaded;
      if (parseCount(line.quantity) > left)
        ctx.addIssue({ code: "custom", path: ["lines", i, "quantity"], message: `Only ${formatQty(left, line.unit)} left to load.` });
    });
    if (!values.lines.some((line) => parseCount(line.quantity) > 0))
      ctx.addIssue({ code: "custom", path: ["lines"], message: "Enter a quantity for at least one line." });
    // The container takes its orders' terms (CON-3 checks the same): never a mix, never an order without terms.
    const terms = loadTerms(values.lines);
    if (terms.mixed) ctx.addIssue({ code: "custom", path: ["lines"], message: TERMS_TEXT.mixed(terms.fob, terms.cnf) });
    else if (terms.missing.length > 0) ctx.addIssue({ code: "custom", path: ["lines"], message: TERMS_TEXT.missing(terms.missing) });
  });
export type LoadContainerValues = z.infer<typeof loadContainerSchema>;

type DatesContext = Pick<ContainerDetail, "loadedOn" | "sailedOn">;

/** The CON-5 date rules for the fields this action shows; the ETA is checked against the new or saved sailing date. */
export const containerDatesSchema = (action: ContainerAction, container: DatesContext, today: string) =>
  z.object({ sailedOn: z.string(), eta: z.string() }).superRefine((values, ctx) => {
    const fields = actionFields(action);
    const issue = (path: "sailedOn" | "eta", message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    const sailedOn = fields.includes("sailedOn") ? values.sailedOn : (container.sailedOn ?? "");
    const loadedOn = container.loadedOn ?? "";
    if (fields.includes("sailedOn")) {
      if (!sailedOn) issue("sailedOn", DATE_MESSAGES.sailedOnNeeded);
      else if (sailedOn < loadedOn) issue("sailedOn", DATE_MESSAGES.sailedBeforeLoading);
      else if (sailedOn > today) issue("sailedOn", DATE_MESSAGES.sailedFuture);
    }
    if (fields.includes("eta")) {
      if (!values.eta) issue("eta", DATE_MESSAGES.etaNeeded);
      else if (values.eta < loadedOn) issue("eta", DATE_MESSAGES.etaBeforeLoading);
      else if (values.eta < sailedOn) issue("eta", DATE_MESSAGES.etaBeforeSailing);
    }
  });
