"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { DialogBodyLoading, preloadOn, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { AdvanceSupplierOption } from "@/lib/api/deposits-types";
import type { OrderOptions } from "@/lib/api/types";
import { notifySuccess } from "@/lib/feedback";
import type { Currency } from "@/types/domain";

// The forms load on demand (payment-forms.tsx, one chunk with Edit and Void): when the browser is idle, or on hover or
// focus of the trigger. The trigger and the dialog's title stay in the page.
const loadForms = () => import("./payment-forms");
const SupplierPaymentForm = dynamic(() => loadForms().then((m) => m.SupplierPaymentForm), { loading: DialogBodyLoading });
const AgentPaymentForm = dynamic(() => loadForms().then((m) => m.AgentPaymentForm), { loading: DialogBodyLoading });

/** An ADV-5 supplier: its currencies (D10), signed balances, rate (for its own currency) and whether it is held. */
export type SupplierChoice = AdvanceSupplierOption;
/** The order a sea freight payment belongs to: its currency and the rate to start from (the order's or the supplier's; null when none). */
export type FreightOrder = { orderId: string; po: string; currency: Currency; exchangeRate: number | null };

/**
 * Record payment (PAY-2, the unified supplier ledger): money already paid to a supplier, recorded against the supplier,
 * never an order. It goes to the supplier's account in the chosen currency; the supplier's orders settle from the
 * account, oldest first. `supplierId`: opened from an order, that order's supplier, fixed. Records only.
 */
/**
 * `canApprove` (Management, payments Full): a payment dated before the credits that settle a protected final landed
 * cost (409 final_settlement_approval) asks for the approval's reason; anyone else sees the API's message.
 */
export function RecordPaymentDialog({
  suppliers,
  supplierId,
  canApprove = false,
  children,
}: {
  suppliers: SupplierChoice[];
  supplierId?: string;
  canApprove?: boolean;
  children: React.ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  usePreloadWhenIdle(loadForms);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild {...preloadOn(loadForms)}>
        {children}
      </DialogTrigger>
      <DialogContent className="gap-0 pb-[26px]">
        <DialogHeader className="gap-[7px]">
          <DialogTitle className="text-[21px] leading-[19px]">Record payment</DialogTitle>
          <DialogDescription className="text-sm leading-5">
            A payment already made to a supplier. It goes to the supplier&apos;s account in its currency; the supplier&apos;s orders are settled from the account,
            oldest first.
          </DialogDescription>
        </DialogHeader>
        <SupplierPaymentForm
          suppliers={suppliers}
          fixedId={supplierId}
          canApprove={canApprove}
          onCancel={() => setOpen(false)}
          onSaved={(message) => {
            notifySuccess(message);
            setOpen(false);
            router.refresh();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Record sea freight payment (PAY-2, the shipping-agent body): a payment to the order's shipping agent, kept on the
 * order in its currency. It is never posted to the supplier's account.
 */
export function RecordSeaFreightDialog({ order, agents, children }: { order: FreightOrder; agents: OrderOptions["agents"]; children: React.ReactElement }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  usePreloadWhenIdle(loadForms);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild {...preloadOn(loadForms)}>
        {children}
      </DialogTrigger>
      <DialogContent className="gap-0 pb-[26px]">
        <DialogHeader className="gap-[7px]">
          <DialogTitle className="text-[21px] leading-[19px]">Record sea freight payment for {order.po}</DialogTitle>
          <DialogDescription className="text-sm leading-5">
            A payment already made to the shipping agent for this order. It counts as sea freight, not as a payment to the supplier.
          </DialogDescription>
        </DialogHeader>
        <AgentPaymentForm
          order={order}
          agents={agents}
          onCancel={() => setOpen(false)}
          onSaved={() => {
            notifySuccess(`Sea freight payment recorded for ${order.po}`);
            setOpen(false);
            router.refresh();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
