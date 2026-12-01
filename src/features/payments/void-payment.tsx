"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { DialogBodyLoading, preloadOn, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { rowActionClass } from "@/features/orders/delete-order";
import type { PaymentRow } from "@/lib/api/ledger-types";
import { formatDate, formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";

import { HELD_MESSAGE } from "./money";

// The form loads on demand with Record payment's (payment-forms.tsx): when the browser is idle, or on hover or focus of Void.
const loadForms = () => import("./payment-forms");
const VoidPaymentForm = dynamic(() => loadForms().then((m) => m.VoidPaymentForm), { loading: DialogBodyLoading });

// PAY-3 after the unified ledger: a payment is never deleted, only voided with a reason (payments Full). The row stays,
// marked voided, and leaves every total; a posted supplier payment also gets a void entry on its account, whose balance
// before and after the API answers. Proposed wording.

export const VOID_TEXT = {
  reason: "Enter the reason for voiding this payment.",
  voided: "Payment voided",
};

/** The facts a void shows; a PAY-1, ORD-4 or ledger payment row. `held`: its account is pending review (D4). */
export type VoidablePayment = Pick<PaymentRow, "id" | "po" | "supplier" | "currency" | "kind" | "payee" | "payeeRole" | "amountCny" | "status" | "paidOn" | "dueDate" | "rateInr" | "amountInr" | "mode" | "reference"> & {
  held?: boolean;
};

export const dateOf = (p: VoidablePayment) => (p.status === "paid" ? p.paidOn : p.dueDate);

/**
 * "Void" in a row's Actions, and its dialog: the reason, then the API's balance before and after. `voided`: no Void
 * button, but an open dialog stays: the refresh after a void marks the row voided while its result is still showing.
 * A held account's payment (D4): the API refuses every write to it (409), so Void is shown disabled with the reason.
 */
export function VoidPaymentButton({ payment, voided = false }: { payment: VoidablePayment; voided?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // The page is refreshed when the dialog closes, never while the "Payment voided" result is shown: a refresh under an
  // open result could replace the row (or the page) that holds it, and the result would vanish before it is read.
  const changed = useRef(false);
  const openChange = (next: boolean) => {
    setOpen(next);
    if (!next && changed.current) {
      changed.current = false;
      router.refresh();
    }
  };
  const date = dateOf(payment);
  usePreloadWhenIdle(loadForms, !voided && !payment.held);
  return (
    <>
      {voided ? null : payment.held ? (
        <button type="button" disabled title={HELD_MESSAGE} aria-label={`Void unavailable: ${HELD_MESSAGE}`} className={cn(rowActionClass, "cursor-not-allowed text-muted-foreground")}>
          Void
        </button>
      ) : (
        <button
          type="button"
          aria-label={`Void payment of ${date ? formatDate(date) : "no date"}, ${formatMoney(payment.amountCny, payment.currency)}`}
          className={cn(rowActionClass, "text-danger")}
          {...preloadOn(loadForms)}
          onClick={(event) => {
            // A row click would select its order.
            event.stopPropagation();
            setOpen(true);
          }}
        >
          Void
        </button>
      )}
      <Dialog open={open} onOpenChange={openChange}>
        <DialogContent className="gap-0 pb-[26px] sm:max-w-[500px]" onClick={(event) => event.stopPropagation()}>
          <VoidPaymentForm payment={payment} onClose={() => openChange(false)} onChanged={() => (changed.current = true)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
