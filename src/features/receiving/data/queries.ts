import { canOpen, hasAccess } from "@/config/navigation";
import { ApiError } from "@/lib/api/errors";
import { apiGet } from "@/lib/api/server";
import type { ReceiptListItem, ReceiptOptions } from "@/lib/api/types";
import { getMe } from "@/lib/session";
import { todayInIndia } from "@/lib/today";

import { type DeliveryReceipt, receivingKpis, toReceiptRow, uniqueSorted } from "../receiving-logic";

// Receiving (China) reads REC-1 and REC-2 (docs/live-screens-contracts.md). These calls read the session cookie, so
// the pages render inside the (app) loading.tsx Suspense boundary; failures throw to error.tsx.

/** REC-1 has no counted-short fact, so a row is only partly received or complete. */
export type ReceiptState = "partly" | "complete";

export type ReceiptRow = {
  id: string;
  receivedOn: string;
  orderId: string;
  po: string;
  supplier: string;
  item: string;
  office: string;
  ordered: number;
  unit: string;
  thisReceipt: number;
  totalSoFar: number;
  /** What the main line still lacks after this receipt, never negative; null ("–"): not known. */
  short: number | null;
  bundles: number;
  receivedBy: string;
  state: ReceiptState;
  statusLabel: string;
  /** What this receipt brought in: "60 pcs Denim jeans, 20 pcs Track pants" (the main line alone on an older backend). */
  received: string;
  /** Containers holding goods only this receipt covers, so it can't be deleted while any; null: not known. */
  containers: string[] | null;
  /**
   * The receipt's lines for the report download: `ordered` is the order line's quantity and `received` that line over
   * every receipt so far (null from an older backend, as are the notes' "").
   */
  lines: { item: string; unit: string; quantity: number; ordered: number | null; received: number | null }[];
  deliveryNote: string;
  shortRemark: string;
};

export type ReceiptLine = {
  item: string;
  unit: string;
  ordered: number;
  receivedEarlier: number;
  receivedNow: number;
  /** Per unit, in the order's currency; lines with a price reduce the payment when short. */
  unitPrice?: number;
};

export type ReceivingListData = Awaited<ReturnType<typeof getReceivingList>>;
export type RecordReceiptData = NonNullable<Awaited<ReturnType<typeof getRecordReceipt>>>;

/** REC-2 needs receiving >= Enter: a viewer gets null and "Waiting to be received" shows "–". */
const nullOn403 = (error: unknown): null => {
  if (error instanceof ApiError && error.status === 403) return null;
  throw error;
};

/**
 * Receiving (China) list: REC-1 rows, KPIs from them (and REC-2's waiting orders), filter options from the rows, and
 * what the signed-in user may do: record receipts (receiving >= Enter), delete them (receiving Full: Management, REC-4)
 * and open orders from the PO.
 */
export async function getReceivingList() {
  const [items, options, me] = await Promise.all([
    apiGet<ReceiptListItem[]>("/receipts"),
    apiGet<ReceiptOptions>("/receipts/options").catch(nullOn403),
    getMe(),
  ]);
  return {
    receipts: items.map(toReceiptRow),
    kpis: receivingKpis(items, options, todayInIndia()),
    offices: uniqueSorted(items.map((r) => r.office)),
    suppliers: uniqueSorted(items.map((r) => r.supplier)),
    canRecord: !!me && hasAccess(me, "receiving", "Enter"),
    canDelete: !!me && hasAccess(me, "receiving", "Full"),
    // Management (payments Full) approves a delete that changes a final landed cost (REC-4 409, owner rule 2026-11-23).
    canApprove: !!me && hasAccess(me, "payments", "Full"),
    linkPos: !!me && canOpen(me, "/orders"),
  };
}

/**
 * Record receipt: REC-2 choices, REC-1 for the deliveries panel, and the signed-in user (the API sets receivedBy).
 * null when the user can't enter receipts (receiving below Enter): the page shows an access message instead.
 */
export async function getRecordReceipt() {
  // ponytail: reads every receipt for the deliveries panel; filter server-side (REC-1 ?orderId=) if the list grows large.
  // Both are asked for alongside ME-1; below receiving Enter their answers (403) are dropped unread.
  const lists = Promise.all([apiGet<ReceiptOptions>("/receipts/options"), apiGet<ReceiptListItem[]>("/receipts")]);
  lists.catch(() => {});
  const me = await getMe();
  if (!me || !hasAccess(me, "receiving", "Enter")) return null;
  const [options, all] = await lists;
  // The page gets only what the deliveries panel shows (deliveryEvents): the receipts of the orders it can choose, each
  // with the fields the panel prints, not every receipt with its lines, notes and containers.
  const choosable = new Set(options.orders.map((order) => order.orderId));
  const receipts: DeliveryReceipt[] = all
    .filter((r) => choosable.has(r.orderId))
    .map(({ orderId, receivedOn, office, item, unit, ordered, thisReceipt, totalSoFar, bundles, receivedBy }) => ({
      orderId,
      receivedOn,
      office,
      item,
      unit,
      ordered,
      thisReceipt,
      totalSoFar,
      bundles,
      receivedBy,
    }));
  // canApprove: Management (payments Full) may approve a receipt that changes a final landed cost (REC-3 409).
  return { options, receipts, receivedBy: me.name, today: todayInIndia(), canApprove: hasAccess(me, "payments", "Full") };
}
