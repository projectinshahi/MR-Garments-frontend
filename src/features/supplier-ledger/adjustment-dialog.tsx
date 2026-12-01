"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import { DialogBodyLoading, preloadOn, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import type { CreateAdjustmentBody } from "@/lib/api/ledger-types";
import type { Currency } from "@/types/domain";

import type { AdjustmentValues } from "./adjustment-form";

// Management adjustment (LED-3, D13, payments Full): a signed correction of one supplier account with a reason. It is
// not a supplier payment. The sign is chosen explicitly (increase or decrease), the idempotency key is made once per
// opened dialog, and the API's balance before and after is shown once it is saved. Proposed wording.

export const ADJUSTMENT_NOTICE = "An adjustment changes the supplier's account balance. It is not a supplier payment.";

/** The LED-3 body: a decrease is sent negative; INR takes no rate. */
export const toAdjustmentBody = ({ direction, amount, currency, entryDate, rateInr, reason }: AdjustmentValues, idempotencyKey: string): CreateAdjustmentBody => ({
  currency,
  amount: direction === "decrease" ? -amount : amount,
  entryDate,
  ...(rateInr === undefined ? {} : { rateInr }),
  reason,
  idempotencyKey,
});

export type AdjustmentSupplier = { id: string; name: string; currency: Currency; exchangeRate: number | null; currencyOptions: Currency[]; balances: { currency: Currency; balanceCny: number }[] };

// The form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of the trigger.
const loadForm = () => import("./adjustment-form");
const AdjustmentForm = dynamic(() => loadForm().then((m) => m.AdjustmentForm), { loading: DialogBodyLoading });

export function AdjustmentDialog({ supplier, children }: { supplier: AdjustmentSupplier; children: React.ReactElement }) {
  const [open, setOpen] = useState(false);
  usePreloadWhenIdle(loadForm);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild {...preloadOn(loadForm)}>
        {children}
      </DialogTrigger>
      <DialogContent className="gap-0 pb-[26px]">
        <AdjustmentForm supplier={supplier} onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
