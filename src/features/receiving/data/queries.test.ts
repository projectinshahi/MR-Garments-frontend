import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";
import type { ReceiptListItem, ReceiptOptions } from "@/lib/api/types";

import { getReceivingList, getRecordReceipt } from "./queries";

const apiGet = vi.fn();
vi.mock("@/lib/api/server", () => ({ apiGet: (path: string) => apiGet(path) }));
const getMe = vi.fn();
vi.mock("@/lib/session", () => ({ getMe: () => getMe() }));
const manager = { name: "Chen Yu", shell: "management", permissions: { receiving: "Enter", ordersView: "View" } };
/** China staff with receiving View only and no Orders access. */
const viewer = { name: "Li Na", shell: "staff", permissions: { receiving: "View", ordersView: "None" } };

const row: ReceiptListItem = {
  id: "r1",
  receivedOn: "2026-10-24",
  orderId: "o35",
  po: "PO-2035",
  supplier: "Shenzhen Apparel",
  item: "Men's jackets",
  office: "Guangzhou office",
  ordered: 1200,
  unit: "pcs",
  thisReceipt: 1200,
  totalSoFar: 1200,
  bundles: 24,
  receivedBy: "Chen Yu",
};
const options: ReceiptOptions = { offices: [{ id: "loc-gz", name: "Guangzhou office" }], orders: [] };

const answer = (routes: Record<string, unknown>) =>
  apiGet.mockImplementation(async (path: string) => {
    const value = routes[path];
    if (value instanceof Error) throw value;
    return value;
  });

beforeEach(() => {
  vi.clearAllMocks();
  getMe.mockResolvedValue(manager);
});

describe("getReceivingList", () => {
  it("maps REC-1 rows and takes the filter options from them", async () => {
    answer({ "/receipts": [row, { ...row, id: "r0", supplier: "Foshan Fabrics", office: "Yiwu office" }], "/receipts/options": options });
    const data = await getReceivingList();
    expect(data.receipts[0]).toMatchObject({ id: "r1", po: "PO-2035", state: "complete", statusLabel: "Complete", short: 0, bundles: 24 });
    expect(data.offices).toEqual(["Guangzhou office", "Yiwu office"]);
    expect(data.suppliers).toEqual(["Foshan Fabrics", "Shenzhen Apparel"]);
    expect(data.kpis.waitingToBeReceived).toBe(0);
    // Receiving Enter records receipts but doesn't delete them (REC-4 is receiving Full).
    expect(data).toMatchObject({ canRecord: true, canDelete: false, linkPos: true });
  });

  it("offers Delete with receiving Full (Management), with what each receipt brought in and its containers", async () => {
    getMe.mockResolvedValue({ ...manager, permissions: { receiving: "Full", ordersView: "View" } });
    const lines = [
      { item: "Men's jackets", unit: "pcs", quantity: 1200 },
      { item: "Cotton fabric", unit: "m", quantity: 40 },
    ] as const;
    answer({ "/receipts": [{ ...row, lines, containers: ["TCLU6000001"] }, { ...row, id: "r0" }], "/receipts/options": options });
    const data = await getReceivingList();
    expect(data.canDelete).toBe(true);
    expect(data.receipts[0]).toMatchObject({ orderId: "o35", received: "1,200 pcs Men's jackets, 40 m Cotton fabric", containers: ["TCLU6000001"] });
    // A backend without the fields: the main line, containers unknown.
    expect(data.receipts[1]).toMatchObject({ received: "1,200 pcs Men's jackets", containers: null });
  });

  it("hides Record receipt and PO links from a viewer without Enter or Orders access", async () => {
    getMe.mockResolvedValue(viewer);
    answer({ "/receipts": [row], "/receipts/options": new ApiError(403, "forbidden", "No") });
    expect(await getReceivingList()).toMatchObject({ canRecord: false, linkPos: false });
  });

  it("shows an unknown waiting count to a viewer without REC-2 access", async () => {
    answer({ "/receipts": [], "/receipts/options": new ApiError(403, "forbidden", "No") });
    const data = await getReceivingList();
    expect(data.receipts).toEqual([]);
    expect(data.kpis.waitingToBeReceived).toBeNull();
  });

  it("rejects when the API fails, never falling back", async () => {
    answer({ "/receipts": new ApiError(500, "unexpected", "Something went wrong."), "/receipts/options": options });
    await expect(getReceivingList()).rejects.toBeInstanceOf(ApiError);
    answer({ "/receipts": [], "/receipts/options": new ApiError(500, "unexpected", "Something went wrong.") });
    await expect(getReceivingList()).rejects.toBeInstanceOf(ApiError);
  });
});

describe("getRecordReceipt", () => {
  it("returns the REC-2 choices, the signed-in user and only what the deliveries panel shows of REC-1", async () => {
    const choosable: ReceiptOptions = { ...options, orders: [{ orderId: "o35" } as ReceiptOptions["orders"][number]] };
    const full = { ...row, lines: [{ item: "Men's jackets", unit: "pcs" as const, quantity: 1200 }], deliveryNote: "DN-1", shortRemark: "", containers: [] };
    // o40 is past receiving (not a choice), so its receipts can't show.
    answer({ "/receipts": [full, { ...row, id: "r2", orderId: "o40" }], "/receipts/options": choosable });
    const data = await getRecordReceipt();
    expect(data).toMatchObject({ options: choosable, receivedBy: "Chen Yu" });
    expect(data?.receipts).toEqual([
      { orderId: "o35", receivedOn: "2026-10-24", office: "Guangzhou office", item: "Men's jackets", unit: "pcs", ordered: 1200, thisReceipt: 1200, totalSoFar: 1200, bundles: 24, receivedBy: "Chen Yu" },
    ]);
    expect(data?.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("is null below receiving Enter: REC-1/REC-2 are asked for alongside ME-1, their refusal dropped unread", async () => {
    answer({ "/receipts": new ApiError(403, "forbidden", "No"), "/receipts/options": new ApiError(403, "forbidden", "No") });
    getMe.mockResolvedValue(viewer);
    expect(await getRecordReceipt()).toBeNull();
    getMe.mockResolvedValue(null);
    expect(await getRecordReceipt()).toBeNull();
  });

  it("rejects when REC-2 fails", async () => {
    answer({ "/receipts": [row], "/receipts/options": new ApiError(403, "forbidden", "No") });
    await expect(getRecordReceipt()).rejects.toBeInstanceOf(ApiError);
  });
});
