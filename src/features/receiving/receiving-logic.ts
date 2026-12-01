import { format, parseISO } from "date-fns";

import type { ReceiptListItem, ReceiptOptions } from "@/lib/api/types";
import { formatNumber, formatQty, formatShortDate } from "@/lib/formatters";

import type { ReceiptLine, ReceiptRow, ReceiptState } from "./data/queries";

export const ALL = "all";

export type ReceiptFilters = { query: string; office: string; supplier: string; state: ReceiptState | typeof ALL };

/** Client-side list filtering: PO or supplier search, office, supplier and status chip. */
export function filterReceipts(rows: ReceiptRow[], { query, office, supplier, state }: ReceiptFilters) {
  const q = query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.po.toLowerCase().includes(q) || r.supplier.toLowerCase().includes(q)) &&
      (office === ALL || r.office === office) &&
      (supplier === ALL || r.supplier === supplier) &&
      (state === ALL || r.state === state),
  );
}

export const uniqueSorted = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));

/** Ordered against received, never negative: what is still to receive, or what came in above the order. */
export const balanceOf = (ordered: number, received: number) => ({ remaining: Math.max(0, ordered - received), over: Math.max(0, received - ordered) });

/**
 * REC-1 row -> list row. Short is what the main line still lacks after this receipt (the ordered quantity is an
 * estimate, owner rule of 2026-11-27); complete once nothing is left, labelled over-received above the order.
 */
export function toReceiptRow(r: ReceiptListItem): ReceiptRow {
  const { remaining, over } = balanceOf(r.ordered, r.totalSoFar);
  const complete = remaining === 0;
  return {
    id: r.id,
    receivedOn: r.receivedOn,
    orderId: r.orderId,
    po: r.po,
    supplier: r.supplier,
    item: r.item,
    office: r.office,
    ordered: r.ordered,
    unit: r.unit,
    thisReceipt: r.thisReceipt,
    totalSoFar: r.totalSoFar,
    short: remaining,
    bundles: r.bundles,
    receivedBy: r.receivedBy,
    state: complete ? "complete" : "partly",
    statusLabel: !complete ? "Partly received" : over > 0 ? `Over-received ${formatQty(over, r.unit)}` : "Complete",
    received: (r.lines ?? [{ item: r.item, unit: r.unit, quantity: r.thisReceipt }]).map((l) => `${formatQty(l.quantity, l.unit)} ${l.item}`).join(", "),
    containers: r.containers ?? null,
    lines: (r.lines ?? [{ item: r.item, unit: r.unit, quantity: r.thisReceipt }]).map((l) => ({ item: l.item, unit: l.unit, quantity: l.quantity, ordered: l.ordered ?? null, received: l.received ?? null })),
    deliveryNote: r.deliveryNote ?? "",
    shortRemark: r.shortRemark ?? "",
  };
}

/** Each order's latest receipt: totalSoFar only grows, so the highest one. */
function latestPerOrder<T extends Pick<ReceiptListItem, "orderId" | "totalSoFar">>(items: T[]) {
  const latest = new Map<string, T>();
  for (const r of items) {
    const seen = latest.get(r.orderId);
    if (!seen || r.totalSoFar > seen.totalSoFar) latest.set(r.orderId, r);
  }
  return [...latest.values()];
}

/** List KPIs with today in India. `options` null (no REC-2 access): waiting is unknown. */
export function receivingKpis(items: ReceiptListItem[], options: ReceiptOptions | null, today: string) {
  const thisMonth = items.filter((r) => r.receivedOn.slice(0, 7) === today.slice(0, 7));
  const partlyPos = latestPerOrder(items)
    .filter((r) => r.totalSoFar < r.ordered)
    .map((r) => r.po);
  return {
    month: format(parseISO(today), "MMMM"),
    receiptsThisMonth: thisMonth.length,
    receiptsSupplierCount: new Set(thisMonth.map((r) => r.supplier)).size,
    /** Orders with nothing received yet ("not yet in China office"). */
    waitingToBeReceived: options ? options.orders.filter((o) => o.lines.every((l) => l.receivedEarlier === 0)).length : null,
    partlyReceived: partlyPos.length,
    partlyReceivedPos: partlyPos,
  };
}

/** A line after this receipt (earlier + now against ordered): short, complete or over; never a negative short. */
export function lineStatus(line: ReceiptLine) {
  const { remaining, over } = balanceOf(line.ordered, line.receivedEarlier + line.receivedNow);
  if (remaining > 0) return { tone: "danger", label: `Short ${formatQty(remaining, line.unit)}` } as const;
  if (over > 0) return { tone: "info", label: `Over by ${formatQty(over, line.unit)}` } as const;
  return { tone: "success", label: "Complete" } as const;
}

/** Every line received at least as ordered: REC-2 still offers the order, as a supplier may deliver more. */
export const fullyReceived = (order: ReceiptOptions["orders"][number]) => order.lines.every((l) => l.receivedEarlier >= l.ordered);

const cents = (value: number) => Math.round(value * 100);

/**
 * Effect on the order's value (owner rule of 2026-11-23): an order is worth its received quantity x rate, so this
 * receipt adds what it receives x each line's rate; the API posts that difference to the supplier's account on save.
 * Short goods are simply not valued. `value` is the order's value so far (REC-2, before this receipt).
 */
export function paymentEffect(order: { value: number }, lines: ReceiptLine[]) {
  const additions = lines.flatMap((line) =>
    line.unitPrice === undefined || line.receivedNow <= 0 ? [] : [{ unit: line.unit, quantity: line.receivedNow, unitPrice: line.unitPrice, amount: cents(line.receivedNow * line.unitPrice) / 100 }],
  );
  const added = additions.reduce((sum, d) => sum + cents(d.amount), 0) / 100;
  return { valueBefore: order.value, additions, added, valueAfter: (cents(order.value) + cents(added)) / 100 };
}

/** The REC-1 fields the deliveries panel prints (Record receipt gets only these). */
export type DeliveryReceipt = Pick<
  ReceiptListItem,
  "orderId" | "receivedOn" | "office" | "item" | "unit" | "ordered" | "thisReceipt" | "totalSoFar" | "bundles" | "receivedBy"
>;

/** Deliveries panel: the order's earlier receipts (REC-1, oldest first) and the total so far. Main-line figures. */
export function deliveryEvents(items: DeliveryReceipt[], orderId: string) {
  const receipts = items.filter((r) => r.orderId === orderId).reverse();
  const latest = latestPerOrder(receipts)[0];
  if (!latest) return [];
  return [
    ...receipts.map((r) => ({
      title: `${formatShortDate(r.receivedOn)} · ${r.office}`,
      lines: [`${formatQty(r.thisReceipt, r.unit)} ${r.item} in ${formatNumber(r.bundles)} bundles`, `Received by ${r.receivedBy}`],
      marker: "ring" as const,
    })),
    {
      title: "Total so far",
      lines: [
        `${formatNumber(latest.totalSoFar)} of ${formatQty(latest.ordered, latest.unit)}`,
        `${formatNumber(receipts.reduce((sum, r) => sum + r.bundles, 0))} bundles`,
      ],
      marker: "ring" as const,
    },
  ];
}

// Record receipt form. Quantities stay strings while typed; an empty "Received now" counts as 0.
/** REC-3's own message for field `shortRemark`. */
export const SHORT_REMARK = "Add a remark about the short items.";

/** REC-3 rule: a short remark is required while any line of the order is still short after this receipt. */
export const remarkRequired = (order: ReceiptOptions["orders"][number] | undefined, lines: { orderLineId: string; quantity: string }[]) =>
  !!order?.lines.some((l) => l.receivedEarlier + (Number(lines.find((v) => v.orderLineId === l.orderLineId)?.quantity) || 0) < l.ordered);

export const emptyLines = (options: ReceiptOptions, orderId: string) =>
  (options.orders.find((o) => o.orderId === orderId)?.lines ?? []).map((l) => ({ orderLineId: l.orderLineId, quantity: "" }));
