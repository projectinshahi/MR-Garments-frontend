"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { type FieldErrors, type UseFormRegisterReturn, useForm, useWatch } from "react-hook-form";

import { Callout } from "@/components/shared/cards";
import { dialogFooterButtonClass } from "@/components/shared/confirm-dialog";
import { NativeSelect, RequiredMark } from "@/components/shared/form";
import { SearchCombobox, type SearchOption } from "@/components/shared/search-combobox";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RecordFacts } from "@/features/order-detail/shared/delete-record";
import { FinalApprovalDialog, needsFinalApproval } from "@/features/receiving/final-approval-dialog";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { LedgerChange, PaymentSettlement } from "@/lib/api/ledger-types";
import type { CreatePaymentResponse, EditPaymentResponse, OrderOptions, VoidPaymentResponse } from "@/lib/api/types";
import { handleApiError, notifyError, notifySuccess } from "@/lib/feedback";
import { currencySymbol, formatDate, formatINR, formatMoney, formatRate, rateText } from "@/lib/formatters";
import { todayInIndia } from "@/lib/today";
import { cn } from "@/lib/utils";
import type { Currency } from "@/types/domain";

import { EDIT_TEXT, type EditablePayment, lockedText } from "./edit-payment";
import { balanceText, HELD_MESSAGE, round2 } from "./money";
import type { FreightOrder, SupplierChoice } from "./record-payment-dialog";
import {
  type AgentPaymentInput,
  type AgentPaymentValues,
  agentSchemaFor,
  balanceNow,
  defaultCurrency,
  defaultRate,
  editSchemaFor,
  editStart,
  type EditPaymentInput,
  type EditPaymentValues,
  emptyAgentPayment,
  emptySupplierPayment,
  FORM_FIELD,
  isBlocked,
  minAmountText,
  moneyChanged,
  paymentINR,
  type SupplierPaymentInput,
  type SupplierPaymentValues,
  supplierSchemaFor,
  toAgentPaymentBody,
  toEditPaymentBody,
  toNumber,
  toSupplierPaymentBody,
} from "./record-payment-form";
import { dateOf, VOID_TEXT, type VoidablePayment } from "./void-payment";

// The forms of the payment dialogs: Record payment, Record sea freight payment, Edit payment and Void payment. They
// bring zod, react-hook-form and the payment rules, so they load on demand, one chunk for all four, inside dialogs
// whose triggers and frames stay in the page (record-payment-dialog.tsx, edit-payment.tsx, void-payment.tsx).

// No reference design: built like Add supplier (53) with the New order deposit fields (15).
const fieldClass = "gap-[5px]";
const labelClass = "gap-0.5 text-[12.5px] leading-[15px] font-bold text-label";
const footerButtonClass = "h-[42px] px-[17px]";

type FieldName = "amount" | "paidOn" | "rateInr" | "mode" | "reference" | "notes";
type MoneyErrors = FieldErrors<Pick<SupplierPaymentInput, FieldName>>;

/** Suppliers whose name contains the typed text, any case, in the API's order (by name). */
const searchSuppliers = (options: readonly SearchOption[], query: string) => {
  const text = query.trim().toLowerCase();
  return options.filter((option) => option.label.toLowerCase().includes(text));
};

/** One request id per opened dialog: a retry after a lost answer sends the same one, so the API records the payment once. */
export const newRequestId = () => crypto.randomUUID();

/** 422 fields under their inputs (the first focused); anything else (409 held, 503 maintenance, idempotency) is toasted. */
export function showErrors(error: unknown, setError: (field: never, error: { message: string }, options: { shouldFocus: boolean }) => void, has: (field: string) => boolean) {
  Object.entries(handleApiError(error) ?? {}).forEach(([key, message], index) => {
    const field = FORM_FIELD[key];
    if (field && has(field)) setError(field as never, { message }, { shouldFocus: index === 0 });
    else notifyError(message);
  });
}

// Rendered inside DialogContent, which unmounts on close: the form and its request id start fresh on every open.
export function SupplierPaymentForm({
  suppliers,
  fixedId,
  canApprove,
  onCancel,
  onSaved,
}: {
  suppliers: SupplierChoice[];
  fixedId?: string;
  canApprove: boolean;
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const [approval, setApproval] = useState<{ message: string; values: SupplierPaymentValues } | null>(null);
  const [today] = useState(() => todayInIndia());
  const [requestId] = useState(newRequestId);
  const fixed = fixedId ? suppliers.find((s) => s.id === fixedId) : undefined;
  const supplierOptions = useMemo(() => suppliers.map((s) => ({ value: s.id, label: s.name })), [suppliers]);
  const find = (id: string) => suppliers.find((s) => s.id === id);
  const { register, handleSubmit, setError, setValue, getValues, control, formState } = useForm<SupplierPaymentInput, unknown, SupplierPaymentValues>({
    // The currency's own rules: an INR payment takes no rate. Options are the chosen supplier's (D10).
    resolver: (values, context, options) => {
      const supplier = find(values.supplierId);
      return zodResolver(supplierSchemaFor(today, supplier?.currencyOptions ?? [], values.currency))(values, context, options);
    },
    defaultValues: emptySupplierPayment(fixed, today),
  });
  const { errors } = formState;
  const [supplierId, currency, amount, rateInr] = useWatch({ control, name: ["supplierId", "currency", "amount", "rateInr"] });
  const supplier = find(supplierId);
  const blocked = isBlocked(supplier);
  const symbol = currencySymbol(currency || "CNY");
  const inr = currency === "INR";
  const now = balanceNow(supplier, currency);
  const paid = toNumber(amount);
  const after = round2(now + (Number.isFinite(paid) ? paid : 0));

  /** A new supplier or currency brings its own default rate, never over a rate the user typed. */
  function follow(next: SupplierChoice | undefined, nextCurrency: Currency) {
    const typed = getValues("rateInr");
    if (typed === "" || typed === defaultRate(supplier, currency)) setValue("rateInr", defaultRate(next, nextCurrency));
  }
  /** A new supplier brings its own currency (D10) and rate. */
  function chooseSupplier(id: string) {
    if (id === supplierId) return;
    const match = find(id);
    const nextCurrency = defaultCurrency(match);
    follow(match, nextCurrency);
    setValue("supplierId", id, { shouldValidate: formState.isSubmitted });
    setValue("currency", nextCurrency);
  }

  async function save(values: SupplierPaymentValues, approvalReason?: string) {
    let response: CreatePaymentResponse;
    try {
      response = await apiClient.post<CreatePaymentResponse>("/payments", {
        ...toSupplierPaymentBody(values, requestId),
        ...(approvalReason ? { finalSettlementApproval: { reason: approvalReason } } : {}),
      });
    } catch (error) {
      const final = needsFinalApproval(error);
      if (final && canApprove && !approvalReason) return setApproval({ message: final, values });
      showErrors(error, setError, (field) => field in values);
      return;
    }
    setApproval(null);
    const who = find(values.supplierId)?.name ?? "the supplier";
    const ledger = response.ledger;
    onSaved(
      ledger
        ? `Payment recorded for ${who}. Balance: ${balanceText(ledger.balanceBefore, ledger.currency)} → ${balanceText(ledger.balanceAfter, ledger.currency)}`
        : `Payment recorded for ${who}`,
    );
  }

  return (
    <>
      <form noValidate onSubmit={handleSubmit((values) => save(values))} className="mt-[14px]">
        <div className="grid gap-x-4 gap-y-[14px] sm:grid-cols-2">
          <Field className={cn(fieldClass, "sm:col-span-2")} data-invalid={!!errors.supplierId}>
            <FieldLabel htmlFor="payment-supplier" className={labelClass}>
              Supplier <RequiredMark />
            </FieldLabel>
            {fixed ? (
              <Input id="payment-supplier" readOnly size="sm" value={fixed.name} />
            ) : (
              // A dropdown with a search box, drawn in the page (a native datalist only matched an exact name, so part of
              // a name chose nothing and Currency stayed disabled, and its list depended on the browser).
              <SearchCombobox
                id="payment-supplier"
                value={supplierId}
                onChange={chooseSupplier}
                options={supplierOptions}
                search={searchSuppliers}
                invalid={!!errors.supplierId}
                required
                placeholder="Select supplier"
                searchLabel="Search suppliers"
                searchPlaceholder="Search supplier"
                listLabel="Suppliers"
                noMatch={(query) => `No supplier matches “${query}”.`}
                empty="No supplier to choose. Close and try again."
              />
            )}
            <FieldError errors={[errors.supplierId]} />
          </Field>
          {blocked ? (
            <Callout tone="warning" size="sm" role="alert" className="sm:col-span-2">
              {HELD_MESSAGE} No payment can be recorded for it until the review is done.
            </Callout>
          ) : null}
          <Field className={fieldClass} data-invalid={!!errors.currency}>
            <FieldLabel htmlFor="payment-currency" className={labelClass}>
              Currency <RequiredMark />
            </FieldLabel>
            <NativeSelect
              size="sm"
              id="payment-currency"
              required
              disabled={!supplier || blocked}
              aria-invalid={!!errors.currency}
              {...register("currency", { onChange: (event: { target: { value: string } }) => follow(supplier, event.target.value) })}
              // Controlled: a new supplier brings new options, and the chosen one must show even when it isn't the first.
              value={currency}
            >
              {supplier ? null : <option value="">Choose a supplier first</option>}
              {supplier?.currencyOptions.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </NativeSelect>
            {supplier?.held && !blocked ? (
              <FieldDescription className="text-xs">
                {supplier.currency}: {HELD_MESSAGE}
              </FieldDescription>
            ) : null}
            <FieldError errors={[errors.currency]} />
          </Field>
          <MoneyFields
            register={(field) => register(field)}
            errors={errors}
            today={today}
            symbol={symbol}
            inr={inr}
            rateHint={
              supplier && currency === supplier.currency && supplier.exchangeRate !== null
                ? `Supplier rate now: ${rateText(currency, supplier.exchangeRate)}. Change it if this payment used another.`
                : `No saved rate for ${currency || "this currency"}: enter this payment's.`
            }
          />
        </div>
        <InrLine amount={amount} rateInr={inr ? "1" : rateInr} />
        {supplier && currency && !blocked ? (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="text-[13px] leading-5 text-muted-foreground">Supplier balance ({currency})</span>
            <output aria-label="Balance now and after" className="text-[13.5px] leading-5 font-bold">
              {balanceText(now, currency)} → {balanceText(after, currency)}
            </output>
          </div>
        ) : null}
        <Footer onCancel={onCancel} pending={formState.isSubmitting} disabled={blocked} label="Record payment" />
      </form>
      {/* Outside the form: React bubbles a portal's submit to its React parents. */}
      <FinalApprovalDialog message={approval?.message ?? null} onCancel={() => setApproval(null)} onApprove={(reason) => save(approval!.values, reason)} />
    </>
  );
}

export function AgentPaymentForm({ order, agents, onCancel, onSaved }: { order: FreightOrder; agents: OrderOptions["agents"]; onCancel: () => void; onSaved: () => void }) {
  const [today] = useState(() => todayInIndia());
  const [requestId] = useState(newRequestId);
  const inr = order.currency === "INR";
  const { register, handleSubmit, setError, control, formState } = useForm<AgentPaymentInput, unknown, AgentPaymentValues>({
    resolver: zodResolver(agentSchemaFor(today, order.currency)),
    defaultValues: emptyAgentPayment(today, inr || order.exchangeRate === null ? "" : String(order.exchangeRate)),
  });
  const { errors } = formState;
  const [amount, rateInr] = useWatch({ control, name: ["amount", "rateInr"] });

  async function save(values: AgentPaymentValues) {
    try {
      await apiClient.post<CreatePaymentResponse>("/payments", toAgentPaymentBody(values, order.orderId, requestId));
    } catch (error) {
      showErrors(error, setError, (field) => field in values);
      return;
    }
    onSaved();
  }

  return (
    <form noValidate onSubmit={handleSubmit(save)} className="mt-[14px]">
      <div className="grid gap-x-4 gap-y-[14px] sm:grid-cols-2">
        <Field className={fieldClass} data-invalid={!!errors.agentId}>
          <FieldLabel htmlFor="freight-agent" className={labelClass}>
            Shipping agent <RequiredMark />
          </FieldLabel>
          <NativeSelect size="sm" id="freight-agent" required aria-invalid={!!errors.agentId} {...register("agentId")}>
            <option value="">Select agent</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </NativeSelect>
          <FieldError errors={[errors.agentId]} />
        </Field>
        <Field className={fieldClass} data-invalid={!!errors.kind}>
          <FieldLabel htmlFor="freight-kind" className={labelClass}>
            Kind <RequiredMark />
          </FieldLabel>
          <NativeSelect size="sm" id="freight-kind" required aria-invalid={!!errors.kind} {...register("kind")}>
            <option value="">Select kind</option>
            <option value="Deposit">Deposit</option>
            <option value="Balance">Balance</option>
          </NativeSelect>
          <FieldError errors={[errors.kind]} />
        </Field>
        <MoneyFields
          register={(field) => register(field)}
          errors={errors}
          today={today}
          symbol={currencySymbol(order.currency)}
          inr={inr}
          rateHint={order.exchangeRate !== null && !inr ? `Saved rate: ${rateText(order.currency, order.exchangeRate)}. Change it if this payment used another.` : "No saved rate: enter this payment's."}
        />
      </div>
      <InrLine amount={amount} rateInr={inr ? "1" : rateInr} />
      <Footer onCancel={onCancel} pending={formState.isSubmitting} label="Record payment" />
    </form>
  );
}

/**
 * Amount, date, rate (not for INR), mode, reference and notes: the fields both payments share. Edit payment only:
 * `locked` makes the date and rate read-only with that note under each (a visible note, not a tooltip); `amountHint`
 * goes under the amount.
 */
export function MoneyFields({
  register,
  errors,
  today,
  symbol,
  inr,
  rateHint,
  locked,
  amountHint,
}: {
  register: (field: FieldName) => UseFormRegisterReturn;
  errors: MoneyErrors;
  today: string;
  symbol: string;
  inr: boolean;
  rateHint: string;
  locked?: string;
  amountHint?: string;
}) {
  const lockNote = (id: string) => (locked ? <FieldDescription id={id} className="text-xs">{locked}</FieldDescription> : null);
  return (
    <>
      <Field className={fieldClass} data-invalid={!!errors.amount}>
        <FieldLabel htmlFor="payment-amount" className={labelClass}>
          Amount ({symbol}) <RequiredMark />
        </FieldLabel>
        <Input id="payment-amount" required inputMode="decimal" placeholder={symbol} size="sm" aria-invalid={!!errors.amount} {...register("amount")} />
        {amountHint ? <FieldDescription className="text-xs">{amountHint}</FieldDescription> : null}
        <FieldError errors={[errors.amount]} />
      </Field>
      <Field className={fieldClass} data-invalid={!!errors.paidOn}>
        <FieldLabel htmlFor="payment-paid-on" className={labelClass}>
          Paid on <RequiredMark />
        </FieldLabel>
        <Input
          id="payment-paid-on"
          required
          type="date"
          max={today}
          size="sm"
          readOnly={!!locked}
          aria-describedby={locked ? "payment-paid-on-locked" : undefined}
          aria-invalid={!!errors.paidOn}
          {...register("paidOn")}
        />
        {lockNote("payment-paid-on-locked")}
        <FieldError errors={[errors.paidOn]} />
      </Field>
      {inr ? null : (
        <Field className={fieldClass} data-invalid={!!errors.rateInr}>
          <FieldLabel htmlFor="payment-rate" className={labelClass}>
            Rate (₹ per {symbol}) <RequiredMark />
          </FieldLabel>
          <Input
            id="payment-rate"
            required
            inputMode="decimal"
            size="sm"
            readOnly={!!locked}
            aria-describedby={locked ? "payment-rate-locked" : undefined}
            aria-invalid={!!errors.rateInr}
            {...register("rateInr")}
          />
          {lockNote("payment-rate-locked") ?? <FieldDescription className="text-xs">{rateHint}</FieldDescription>}
          <FieldError errors={[errors.rateInr]} />
        </Field>
      )}
      <Field className={fieldClass} data-invalid={!!errors.mode}>
        <FieldLabel htmlFor="payment-mode" className={labelClass}>
          Mode <RequiredMark />
        </FieldLabel>
        <Input id="payment-mode" required maxLength={100} size="sm" aria-invalid={!!errors.mode} {...register("mode")} />
        <FieldError errors={[errors.mode]} />
      </Field>
      <Field className={fieldClass} data-invalid={!!errors.reference}>
        <FieldLabel htmlFor="payment-reference" className={labelClass}>
          Reference
        </FieldLabel>
        <Input id="payment-reference" maxLength={100} size="sm" placeholder="Transaction number" aria-invalid={!!errors.reference} {...register("reference")} />
        <FieldError errors={[errors.reference]} />
      </Field>
      <Field className={cn(fieldClass, "sm:col-span-2")} data-invalid={!!errors.notes}>
        <FieldLabel htmlFor="payment-notes" className={labelClass}>
          Notes
        </FieldLabel>
        <Textarea id="payment-notes" maxLength={1000} className="min-h-[60px] text-sm" aria-invalid={!!errors.notes} {...register("notes")} />
        <FieldError errors={[errors.notes]} />
      </Field>
    </>
  );
}

export function InrLine({ amount, rateInr }: { amount: string; rateInr: string }) {
  return (
    <div className="mt-[14px] flex items-center justify-between gap-4 border-t border-dashed pt-[7px]">
      <span className="text-[13px] leading-5 text-muted-foreground">Amount in INR</span>
      <output htmlFor="payment-amount payment-rate" className="text-[15px] leading-5 font-bold">
        {formatINR(paymentINR(amount, rateInr))}
      </output>
    </div>
  );
}

export function Footer({ onCancel, pending, disabled = false, label }: { onCancel: () => void; pending: boolean; disabled?: boolean; label: string }) {
  return (
    <DialogFooter className="mt-5 pt-4">
      <Button type="button" variant="outline" className={cn(footerButtonClass, "border-input")} onClick={onCancel}>
        Cancel
      </Button>
      {/* Disabled while the request runs, so one click records one payment. */}
      <Button type="submit" className={footerButtonClass} disabled={pending || disabled}>
        {label}
      </Button>
    </DialogFooter>
  );
}

type EditFormProps = {
  payment: EditablePayment;
  /** Every change is a correction with a reason. */
  legacy: boolean;
  /** A legacy row's settlement (unused or partly used here); null otherwise. */
  settlement: PaymentSettlement | null;
  onClose: () => void;
  onSaved: (message: string | null) => void;
};

// Inside DialogContent, which unmounts on close: every open starts from the saved payment with a new request id, kept
// across this open's retries so a lost answer never records the correction twice.
export function EditPaymentForm({ payment, legacy, settlement, onClose, onSaved }: EditFormProps) {
  const router = useRouter();
  const [today] = useState(() => todayInIndia());
  const [requestId] = useState(newRequestId);
  const [approval, setApproval] = useState<{ message: string; values: EditPaymentValues } | null>(null);
  // 409 settled_payment (fully used meanwhile: nothing left to save) or settlement_change (the change would alter what paid an order).
  const [conflict, setConflict] = useState<{ message: string; final: boolean } | null>(null);
  const partly = settlement?.state === "partly" ? settlement : null;
  const { register, handleSubmit, setError, control, formState } = useForm<EditPaymentInput, unknown, EditPaymentValues>({
    resolver: zodResolver(editSchemaFor(today, payment, { reasonAlways: legacy, minAmount: partly?.usedCny })),
    defaultValues: editStart(payment),
  });
  const { errors } = formState;
  const inr = payment.currency === "INR";
  const [amount, paidOn, rateInr] = useWatch({ control, name: ["amount", "paidOn", "rateInr"] });
  const correction = legacy || moneyChanged(payment, { amount: toNumber(amount), paidOn, rateInr: inr ? undefined : toNumber(rateInr) });
  // A reason alone changes nothing on the payment.
  const changed = Object.keys(formState.dirtyFields).some((field) => field !== "reason");

  async function save(values: EditPaymentValues, approvalReason?: string) {
    setConflict(null);
    let response: EditPaymentResponse;
    try {
      response = await apiClient.patch<EditPaymentResponse>(`/payments/${encodeURIComponent(payment.id)}`, {
        ...toEditPaymentBody(payment, values, requestId, legacy),
        ...(approvalReason ? { finalSettlementApproval: { reason: approvalReason } } : {}),
      });
    } catch (error) {
      // Voided or gone already: say so and show the page as it is now.
      if (error instanceof ApiError && ((error.status === 409 && error.code === "already_voided") || error.status === 404)) {
        notifyError(error.message);
        onSaved(null);
        return;
      }
      if (error instanceof ApiError && error.status === 409 && (error.code === "settled_payment" || error.code === "settlement_change")) {
        setApproval(null);
        const final = error.code === "settled_payment";
        setConflict({ message: error.message, final });
        // Fully used now: the refreshed row says so (and this dialog turns into its explanation).
        if (final) router.refresh();
        return;
      }
      // Editing is Management's (payments Full), who can approve a change to a final landed cost.
      const final = needsFinalApproval(error);
      if (final && !approvalReason) return setApproval({ message: final, values });
      showErrors(error, setError, (field) => field in values);
      return;
    }
    setApproval(null);
    const { ledger, replaced } = response;
    onSaved(
      ledger
        ? `Payment corrected. Balance: ${balanceText(ledger.balanceBefore, ledger.currency)} → ${balanceText(ledger.balanceAfter, ledger.currency)}`
        : replaced
          ? "Payment corrected"
          : EDIT_TEXT.updated,
    );
  }

  return (
    <>
      <form noValidate onSubmit={handleSubmit((values) => save(values))} className="mt-[14px]">
        <div className="grid gap-x-4 gap-y-[14px] sm:grid-cols-2">
          <MoneyFields
            register={(field) => register(field)}
            errors={errors}
            today={today}
            symbol={currencySymbol(payment.currency)}
            inr={inr}
            rateHint={payment.rateInr !== null && !inr ? `Saved: ${rateText(payment.currency, payment.rateInr)}.` : "Enter this payment's rate."}
            locked={partly ? lockedText(partly, payment.currency) : undefined}
            amountHint={partly ? `${minAmountText(partly.usedCny, payment.currency)}.` : undefined}
          />
          {correction ? (
            <Field className="gap-[5px] sm:col-span-2" data-invalid={!!errors.reason}>
              <FieldLabel htmlFor="edit-reason" className="gap-0.5 text-[12.5px] leading-[15px] font-bold text-label">
                Reason for the correction <RequiredMark />
              </FieldLabel>
              <Textarea id="edit-reason" required maxLength={1000} className="min-h-[60px] text-sm" aria-invalid={!!errors.reason} {...register("reason")} />
              <FieldDescription className="text-xs">
                {legacy
                  ? "The payment is voided with this reason and the corrected copy is recorded on the same order."
                  : "The payment is voided with this reason and the corrected one is recorded."}
              </FieldDescription>
              <FieldError errors={[errors.reason]} />
            </Field>
          ) : null}
        </div>
        <InrLine amount={amount} rateInr={inr ? "1" : rateInr} />
        {conflict ? (
          <Callout tone="warning" size="sm" role="alert" className="mt-[14px] [overflow-wrap:anywhere]">
            {conflict.message}
          </Callout>
        ) : null}
        {/* Disabled while the request runs (one click, one correction), until something changed, and once it is fully used. */}
        <Footer onCancel={onClose} pending={formState.isSubmitting} disabled={!changed || !!conflict?.final} label={formState.isSubmitting ? "Saving…" : "Save changes"} />
      </form>
      {/* Outside the form: React bubbles a portal's submit to its React parents. */}
      <FinalApprovalDialog message={approval?.message ?? null} onCancel={() => setApproval(null)} onApprove={(reason) => save(approval!.values, reason)} />
    </>
  );
}

// Inside DialogContent, which unmounts on close: every open starts at the reason.
export function VoidPaymentForm({ payment, onClose, onChanged }: { payment: VoidablePayment; onClose: () => void; onChanged: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  /** Done: the API's answer (`ledger` null when the payment was never posted, an agent's or a due one). */
  const [done, setDone] = useState<{ ledger: LedgerChange | null } | null>(null);
  const agent = payment.payeeRole === "agent";
  const paid = payment.status === "paid";
  const amount = formatMoney(payment.amountCny, payment.currency, { decimals: 2 });
  const date = dateOf(payment);

  // The API's 409 while the Management user gives the approval's reason (owner review of 2026-11-23).
  const [approval, setApproval] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (!reason.trim()) return setError(VOID_TEXT.reason);
    await send();
  }

  async function send(approvalReason?: string) {
    setPending(true);
    try {
      const response = await apiClient.delete<VoidPaymentResponse>(`/payments/${encodeURIComponent(payment.id)}`, {
        reason: reason.trim(),
        ...(approvalReason ? { finalSettlementApproval: { reason: approvalReason } } : {}),
      });
      setApproval(null);
      setDone({ ledger: response?.ledger ?? null });
      notifySuccess(VOID_TEXT.voided);
      onChanged();
    } catch (failure) {
      // Voided or gone already: say so and show the page as it is now.
      if (failure instanceof ApiError && ((failure.status === 409 && failure.code === "already_voided") || failure.status === 404)) {
        notifyError(failure.message);
        onChanged();
        onClose();
        return;
      }
      // Voiding is Management's (payments Full), who can approve a change to a final landed cost.
      const final = needsFinalApproval(failure);
      if (final && !approvalReason) return setApproval(final);
      const fields = handleApiError(failure) ?? {};
      if (fields.reason) setError(fields.reason);
      Object.entries(fields)
        .filter(([key]) => key !== "reason")
        .forEach(([, message]) => notifyError(message));
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <>
        <DialogHeader className="gap-[7px]">
          <DialogTitle className="text-[21px] leading-[26px]">Payment voided</DialogTitle>
          <DialogDescription className="text-sm leading-5">
            {done.ledger
              ? `${payment.supplier}'s ${done.ledger.currency} account: ${balanceText(done.ledger.balanceBefore, done.ledger.currency)} before, ${balanceText(done.ledger.balanceAfter, done.ledger.currency)} after.`
              : agent
                ? "The order's sea freight and the INR total no longer count it. The supplier's account doesn't change."
                : "It was not on the supplier's account, so the balance doesn't change."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-5 pt-4">
          <Button type="button" className={dialogFooterButtonClass} onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <form noValidate onSubmit={submit}>
        <DialogHeader className="gap-[7px]">
          <DialogTitle className="text-[21px] leading-[26px]">Void payment?</DialogTitle>
          <DialogDescription asChild className="flex flex-col gap-2 text-sm leading-5 [overflow-wrap:anywhere]">
            <div>
              <p>
                The payment stays listed, marked voided, and leaves every total.{" "}
                {agent
                  ? "It is a sea freight payment, so the supplier's account doesn't change."
                  : paid
                    ? `A void entry takes ${amount} off ${payment.supplier}'s ${payment.currency} account; its orders settle again from what is left.`
                    : "Nothing was paid, so no balance changes."}{" "}
                This can&apos;t be undone.
              </p>
              <RecordFacts
                facts={[
                  ["Paid to", agent ? `${payment.payee} (shipping agent)` : payment.payee],
                  ["Order", payment.po ?? "None (supplier account)"],
                  ["Type", payment.kind],
                  ["Amount", paid && payment.amountInr !== null && payment.rateInr !== null ? `${amount} · ${formatINR(payment.amountInr)} at ${formatRate(payment.rateInr)}` : amount],
                  [paid ? "Paid on" : "Due on", date ? formatDate(date) : "–"],
                  ...(payment.mode ? [["Mode", payment.mode] satisfies [string, string]] : []),
                  ...(payment.reference ? [["Reference", payment.reference] satisfies [string, string]] : []),
                ]}
              />
            </div>
          </DialogDescription>
        </DialogHeader>
        <Field className="mt-4 gap-[5px]" data-invalid={!!error}>
          <FieldLabel htmlFor="void-reason" className="gap-0.5 text-[12.5px] leading-[15px] font-bold text-label">
            Reason <RequiredMark />
          </FieldLabel>
          <Textarea
            id="void-reason"
            required
            maxLength={1000}
            className="min-h-[70px] text-sm"
            aria-invalid={!!error}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError(null);
            }}
          />
          <FieldError errors={error ? [{ message: error }] : []} />
        </Field>
        <DialogFooter className="mt-5 pt-4">
          <Button type="button" variant="outline" className={cn(dialogFooterButtonClass, "border-input")} onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" className={cn(dialogFooterButtonClass, "bg-destructive text-white hover:bg-danger")} disabled={pending} aria-busy={pending}>
            {pending ? "Voiding…" : "Void payment"}
          </Button>
        </DialogFooter>
      </form>
      {/* Outside the form: React bubbles a portal's submit to its React parents. */}
      <FinalApprovalDialog message={approval} onCancel={() => setApproval(null)} onApprove={(approvalReason) => send(approvalReason)} />
    </>
  );
}
