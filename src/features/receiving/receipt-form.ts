import { z } from "zod";

import type { CreateReceiptBody, ReceiptOptions } from "@/lib/api/types";

import { remarkRequired, SHORT_REMARK } from "./receiving-logic";

// Record receipt's form rules (zod) and its REC-3 body. Kept apart from receiving-logic.ts so only the form screen
// downloads zod, not the Receiving list.

// Proposed wording (not yet in MESSAGES): the messages below.
const WHOLE = "Enter a whole number.";
/** Client checks mirroring REC-3: whole numbers >= 0, at least one line > 0, not after today, remark when short. More than ordered is fine. */
export function receiptSchema(options: ReceiptOptions, today: string) {
  return z
    .object({
      orderId: z.string().min(1, "Choose an order."),
      receivedOn: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date received.")
        .refine((date) => date <= today, "The date can't be after today."),
      locationId: z.string().min(1, "Choose an office."),
      bundles: z.string().trim().regex(/^\d+$/, WHOLE),
      deliveryNote: z.string(),
      shortRemark: z.string(),
      lines: z.array(z.object({ orderLineId: z.string(), quantity: z.string().trim().regex(/^\d*$/, WHOLE) })),
    })
    .superRefine((values, ctx) => {
      const order = options.orders.find((o) => o.orderId === values.orderId);
      if (values.lines.every((line) => !Number(line.quantity))) {
        ctx.addIssue({ code: "custom", path: ["lines"], message: "Enter what was received for at least one item." });
      }
      if (!values.shortRemark.trim() && remarkRequired(order, values.lines)) {
        ctx.addIssue({ code: "custom", path: ["shortRemark"], message: SHORT_REMARK });
      }
    });
}
export type ReceiptFormValues = z.infer<ReturnType<typeof receiptSchema>>;

/** The REC-3 body, exactly. */
export const toReceiptBody = (v: ReceiptFormValues): CreateReceiptBody => ({
  orderId: v.orderId,
  receivedOn: v.receivedOn,
  locationId: v.locationId,
  bundles: Number(v.bundles),
  deliveryNote: v.deliveryNote.trim(),
  shortRemark: v.shortRemark.trim(),
  lines: v.lines.map((l) => ({ orderLineId: l.orderLineId, quantity: Number(l.quantity) })),
});
