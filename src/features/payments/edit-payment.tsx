"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { dialogFooterButtonClass } from "@/components/shared/confirm-dialog";
import { DialogBodyLoading, preloadOn, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { rowActionClass } from "@/features/orders/delete-order";
import type { PaymentRow, PaymentSettlement } from "@/lib/api/ledger-types";
import { notifySuccess } from "@/lib/feedback";
import { formatDate, formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Currency } from "@/types/domain";

import { HELD_MESSAGE, money2, paymentType, settlementText, usedByText } from "./money";

// The form loads on demand with Record payment's (payment-forms.tsx): when the browser is idle, or on hover or focus of Edit.
const loadForms = () => import("./payment-forms");
const EditPaymentForm = dynamic(() => loadForms().then((m) => m.EditPaymentForm), { loading: DialogBodyLoading });

// PAY-4 Edit payment (payments Full, as Void). A current supplier payment (orderless) or a shipping agent's: mode,
// reference and notes change on the payment itself; a new amount, date or rate is a correction (the API voids the
// payment and records the corrected one, both stay listed), so it needs a reason. A legacy supplier row (Deposit or
// Balance, or recorded against a PO; owner decision, option A): every change is a correction that keeps its order and
// kind, always with a reason. Its `settlement` (the API's, never the Paid label) decides what may change: unused, all
// of it; partly used, not the date or rate and an amount of at least what it paid; fully used, nothing. Proposed wording.

export const EDIT_TEXT = {
  updated: "Payment updated",
  blockedTitle: "Can't edit this payment",
  legacyNext: "Void is next to Edit on this payment, and + Record payment is at the top of the Payments page.",
  heldNext: "Payments of an account under review can't change until the review is done.",
  noSettlement: "How much of this payment paid orders isn't known, so it can't be edited. Refresh the page and try again.",
  noRate: "Part of this payment already paid orders and it has no saved INR rate, which can't be added now, so it can't be edited.",
  legacyIntro: "Any change voids this payment and records the corrected copy on the same order and type; both stay listed.",
};

/** "Fully used: ¥5,000.00 paid PO-11218, so it can't be edited." */
export const fullyUsedText = (s: PaymentSettlement, currency: Currency) => `Fully used: ${money2(s.usedCny, currency)} paid ${usedByText(s)}, so it can't be edited.`;
/** "Locked: ¥3,000.00 of this payment already paid PO-11218." */
export const lockedText = (s: PaymentSettlement, currency: Currency) => `Locked: ${money2(s.usedCny, currency)} of this payment already paid ${usedByText(s)}.`;

/** The facts Edit needs; a PAY-1 or ORD-4 payment row. `held`: its account is pending review (D4). */
export type EditablePayment = Pick<
  PaymentRow,
  "id" | "po" | "supplier" | "currency" | "kind" | "payee" | "payeeRole" | "amountCny" | "status" | "paidOn" | "rateInr" | "mode" | "reference" | "notes" | "voided" | "settlement"
> & { held?: boolean };

/** A legacy supplier row (Deposit or Balance on an order, before the ledger): every edit is a correction. */
const isLegacy = (p: EditablePayment) => p.payeeRole === "supplier" && (p.kind !== "Payment" || p.po !== null);

type Blocked = { reason: string; next: string; usedBy?: PaymentSettlement["usedBy"] };

/** Why a payment can't be edited (the API would refuse it), or null: a held account, a legacy row fully used or without its settlement. */
function blockedFor(payment: EditablePayment): Blocked | null {
  if (payment.held) return { reason: HELD_MESSAGE, next: EDIT_TEXT.heldNext };
  if (!isLegacy(payment)) return null;
  const settlement = payment.settlement ?? null;
  if (!settlement) return { reason: EDIT_TEXT.noSettlement, next: EDIT_TEXT.legacyNext };
  if (settlement.state === "settled") return { reason: fullyUsedText(settlement, payment.currency), next: EDIT_TEXT.legacyNext, usedBy: settlement.usedBy };
  // Partly used keeps its saved rate; with none saved (a foreign-currency payment) there is nothing valid to keep.
  if (settlement.state === "partly" && payment.rateInr === null && payment.currency !== "INR")
    return { reason: EDIT_TEXT.noRate, next: EDIT_TEXT.legacyNext, usedBy: settlement.usedBy };
  return null;
}

/**
 * "Edit" in a row's Actions, and its dialog. Nothing for a voided or due payment. A held account, or a legacy row fully
 * used (or without its settlement), opens the reason and what to do instead, never the form. Saving refreshes the page
 * (the row and the KPIs).
 */
export function EditPaymentButton({ payment }: { payment: EditablePayment }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const legacy = isLegacy(payment);
  usePreloadWhenIdle(loadForms, !payment.voided && payment.status === "paid");
  // A due row is never editable (the API answers 409 not_editable), legacy or not.
  if (payment.voided || payment.status !== "paid") return null;
  const blocked = blockedFor(payment);
  const settlement = legacy ? (payment.settlement ?? null) : null;
  return (
    <>
      {/* Always clickable: on a payment that can't be edited it opens the reason (a disabled button gave no answer to a
          click, and its tooltip never shows on a phone). */}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={blocked ? `Edit unavailable: ${blocked.reason}` : `Edit payment of ${payment.paidOn ? formatDate(payment.paidOn) : "no date"}, ${formatMoney(payment.amountCny, payment.currency)}`}
        title={blocked?.reason}
        {...preloadOn(loadForms)}
        className={cn(rowActionClass, blocked && "text-muted-foreground")}
        onClick={(event) => {
          // A row click would select its order.
          event.stopPropagation();
          setOpen(true);
        }}
      >
        Edit
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-0 pb-[26px]" onClick={(event) => event.stopPropagation()}>
          {blocked ? (
            <>
              <DialogHeader className="gap-[7px]">
                <DialogTitle className="text-[21px] leading-[26px]">{EDIT_TEXT.blockedTitle}</DialogTitle>
                <DialogDescription className="text-sm leading-5 [overflow-wrap:anywhere]">{blocked.reason}</DialogDescription>
              </DialogHeader>
              {blocked.usedBy?.length ? (
                <ul aria-label="What this payment paid" className="mt-3 flex flex-col gap-1 text-sm leading-5">
                  {blocked.usedBy.map((used, index) => (
                    <li key={`${used.po}-${index}`} className="flex justify-between gap-3">
                      <span>{used.po ?? "Ledger adjustment"}</span>
                      <strong>{money2(used.amountCny, payment.currency)}</strong>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-3 text-sm leading-5">{blocked.next}</p>
              <DialogFooter className="mt-5 pt-4">
                <Button type="button" className={dialogFooterButtonClass} onClick={() => setOpen(false)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader className="gap-[7px]">
                <DialogTitle className="text-[21px] leading-[26px]">Edit payment</DialogTitle>
                <DialogDescription className="text-sm leading-5 [overflow-wrap:anywhere]">
                  {legacy ? (
                    <>
                      {paymentType(payment)} paid to {payment.supplier}&apos;s {payment.currency} account. {EDIT_TEXT.legacyIntro}
                    </>
                  ) : (
                    <>
                      {payment.payeeRole === "agent" ? `Sea freight paid to ${payment.payee} for ${payment.po}.` : `Paid to ${payment.supplier}'s ${payment.currency} account.`} Mode,
                      reference and notes change on this payment. A new amount, date or rate voids it and records the corrected payment; both stay listed.
                    </>
                  )}
                </DialogDescription>
              </DialogHeader>
              {settlement ? (
                <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm leading-5">
                  <dt className="text-muted-foreground">Order</dt>
                  <dd className="font-bold">{payment.po ?? "None"}</dd>
                  <dt className="text-muted-foreground">Settlement</dt>
                  <dd className="font-bold [overflow-wrap:anywhere]">
                    {settlementText(settlement, payment.currency)}
                    {settlement.state === "partly" ? `, paid ${usedByText(settlement)}` : ""}
                  </dd>
                </dl>
              ) : null}
              <EditPaymentForm
                payment={payment}
                legacy={legacy}
                settlement={settlement}
                onClose={() => setOpen(false)}
                onSaved={(message) => {
                  if (message) notifySuccess(message);
                  setOpen(false);
                  router.refresh();
                }}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
