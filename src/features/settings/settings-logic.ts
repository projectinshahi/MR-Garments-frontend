import type { CreateSupplierBody } from "@/lib/api/types";
import { MESSAGES } from "@/lib/feedback";
import { formatINR, formatNumber, formatRateInr } from "@/lib/formatters";
import type { Currency, RecordStatus } from "@/types/domain";

import type { SupplierDraft } from "./supplier-form";

// No zod here: the Suppliers pages read these helpers, and the supplier form's schema is in supplier-form.ts.
export type { SupplierDraft };

export type StatusFilter = RecordStatus | "All";

// Case- and space-insensitive, so "+86138" finds "+86 138 0013 2244" and "guangzhou textile" finds the name.
const squash = (text: string) => text.toLowerCase().replace(/\s+/g, "");

/** Search (name or phone, or the closest visible columns) and the Active / Inactive / All chips. */
export function filterRecords<T extends { status: RecordStatus }>(
  rows: T[],
  { query, status }: { query: string; status: StatusFilter },
  searchText: (row: T) => string[],
) {
  const needle = squash(query);
  return rows.filter(
    (row) => (status === "All" || row.status === status) && searchText(row).some((text) => squash(text).includes(needle)),
  );
}

// The rate as typed: up to 8 digits and at most 4 decimals (the API's numeric(12,4)); "0" and "0.0000" fail the > 0 rule.
const RATE = /^\d{1,8}(\.\d{1,4})?$/;

/**
 * What is wrong with the rate for `currency`, or null: INR takes any (it is stored as 1); blank is allowed (not set yet);
 * a typed rate needs 0 < rate with at most 4 decimals.
 */
export const exchangeRateProblem = (currency: Currency, exchangeRate: string) =>
  currency === "INR" || exchangeRate.trim() === "" || (RATE.test(exchangeRate) && Number(exchangeRate) > 0) ? null : MESSAGES.exchangeRate;
/** The typed rate as a number, or null while blank (never 0 or 1). */
export const typedRate = (exchangeRate: string) => (exchangeRate.trim() === "" ? null : Number(exchangeRate));
/**
 * On Edit supplier, a blank rate is refused when the supplier already has one (a saved rate can be changed, not
 * removed) or when the currency changes (the old rate means nothing for the new currency): the message, or null.
 */
export const RATE_REQUIRED = {
  keep: "Enter the exchange rate: a saved rate can be changed, not removed.",
  newCurrency: (currency: string) => `Enter the exchange rate for ${currency}: a new currency needs its own rate.`,
};
export const editRateProblem = (saved: { currency: Currency; exchangeRate: number | null }, values: { currency: Currency; exchangeRate: string }) => {
  if (values.currency === "INR" || typedRate(values.exchangeRate) !== null) return null;
  if (saved.currency !== values.currency) return RATE_REQUIRED.newCurrency(values.currency);
  return saved.exchangeRate !== null ? RATE_REQUIRED.keep : null;
};
/** The rate rule as a refinement, for the fields or a form that extends them. */
export const checkExchangeRate = (values: { currency: Currency; exchangeRate: string }, ctx: { addIssue: (issue: { code: "custom"; path: string[]; message: string }) => void }) => {
  const message = exchangeRateProblem(values.currency, values.exchangeRate);
  if (message) ctx.addIssue({ code: "custom", path: ["exchangeRate"], message });
};

/** The MD-2 body: the rate as a number, 1 for an INR supplier whatever its field says, left out while blank (not set). */
export const toSupplierBody = ({ exchangeRate, ...values }: SupplierDraft): CreateSupplierBody => {
  const rate = values.currency === "INR" ? 1 : typedRate(exchangeRate);
  return rate === null ? values : { ...values, exchangeRate: rate };
};

/** A list's "Exchange rate" cell: "₹12.50" (INR per 1 unit), "1.00" for an INR supplier, "Not set" while there is none. */
export const exchangeRateText = (currency: Currency, exchangeRate: number | null) =>
  exchangeRate === null ? "Not set" : currency === "INR" ? "1.00" : formatRateInr(exchangeRate);

/** The code the Add dialog offers: the highest SUP-nnn in the list plus one (SUP-001 for an empty list). */
export function suggestSupplierCode(rows: { code: string }[]) {
  const highest = Math.max(0, ...rows.map((row) => Number(/^SUP-(\d{1,9})$/.exec(row.code)?.[1] ?? 0)));
  return `SUP-${String(highest + 1).padStart(3, "0")}`;
}

/** Teams "Average per piece": "–" until the team holds stock (B6.2, 5.6). */
export const averagePerPieceText = (value: number | null) => (value === null ? "–" : formatINR(value, 2));

/** Items "Item price": the default rate per unit to 2 decimals, or "–" while none is set. */
export const itemPriceText = (price: number | null | undefined) => (price == null ? "–" : formatNumber(price, 2));
