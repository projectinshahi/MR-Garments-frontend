import { z } from "zod";

import { MESSAGES } from "@/lib/feedback";

import { checkExchangeRate } from "./settings-logic";

// The supplier form's rules (zod), kept apart from settings-logic.ts so the pages that only filter or label suppliers
// (the Suppliers list, performance and analytics) don't download zod.

const CODE = /^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// At least five digits, whatever surrounds them: "+86 138 0013 2244", "WeChat 13800132244" (the API's rule too).
const hasPhoneDigits = (phone: string) => (phone.match(/\d/g)?.length ?? 0) >= 5;

/**
 * Add / Edit supplier (53_17.4, and the Suppliers page), the fields of the MD-2 body. The code and the name are
 * required (the code is offered as the next SUP-nnn); the currency (CNY, USD or INR) is the one currency of the
 * supplier's new orders and deposits, and the exchange rate (INR per 1 unit of it) is optional: left blank it is "not
 * set" (each payment, deposit and advance then asks for its own rate), given it is checked (checkExchangeRate); INR's is
 * fixed at 1. Email and phone are checked for shape when given. The API applies
 * the same rules (backend docs/suppliers.md, docs/supplier-currency.md).
 */
export const supplierFields = z.object({
  code: z.string().trim().regex(CODE, MESSAGES.supplierCode).transform((code) => code.toUpperCase()),
  name: z.string().trim().min(1, MESSAGES.supplierNameEmpty),
  country: z.string().trim(),
  city: z.string().trim(),
  state: z.string().trim(),
  postalCode: z.string().trim(),
  contactPerson: z.string().trim(),
  email: z.string().trim().refine((email) => email === "" || EMAIL.test(email), MESSAGES.emailInvalid),
  phone: z.string().trim().refine((phone) => phone === "" || hasPhoneDigits(phone), MESSAGES.phoneInvalid),
  currency: z.string().regex(/^[A-Z]{3}$/, MESSAGES.currency),
  /** INR per 1 unit of `currency`, as typed; "" while never set. Read-only "1" for an INR supplier. */
  exchangeRate: z.string().trim(),
  address: z.string().trim(),
  paymentTerms: z.string().trim(),
  taxNumber: z.string().trim(),
  notes: z.string().trim(),
});
export type SupplierDraft = z.infer<typeof supplierFields>;

export const supplierSchema = supplierFields.superRefine(checkExchangeRate);
