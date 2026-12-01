import { describe, expect, it } from "vitest";

import { breakdownParts, convertPayments, costByTeam, listPos, searchOrders, shareOfTotal } from "./cost-math";
import type { LandedCostRow } from "./data/queries";

const row = (partial: Partial<LandedCostRow>): LandedCostRow => ({
  orderId: "o1",
  po: "PO-2028",
  currency: "CNY",
  supplier: { id: "s1", name: "Guangzhou Textile Co." },
  item: "Denim jeans",
  quantity: 2500,
  unit: "pcs",
  terms: "CNF",
  goodsInr: 980000,
  seaFreightInr: 0,
  clearingInr: 370500,
  transportInr: 26500,
  totalInr: 1377000,
  stockedPieces: 2500,
  perPieceInr: 550.8,
  final: true,
  waitingFor: null,
  teams: [],
  goodsPayments: [],
  ...partial,
});

describe("landed cost math (31_12_Landed_Cost.jpeg)", () => {
  it("splits a CNF order into goods, duty and transport with one-decimal shares", () => {
    const parts = breakdownParts(row({}));
    expect(parts.map((part) => part.key)).toEqual(["goods", "duty", "transport"]);
    expect(shareOfTotal(parts.map((part) => part.value))).toEqual({ total: 1377000, percents: [71.2, 26.9, 1.9] });
    expect(shareOfTotal([0, 0]).percents).toEqual([0, 0]);
  });

  it("adds sea freight as a part when it was paid (FOB), and counts waiting parts as 0", () => {
    const parts = breakdownParts(row({ terms: "FOB", seaFreightInr: 38000, clearingInr: null, transportInr: null }));
    expect(parts.map((part) => [part.key, part.value])).toEqual([
      ["goods", 980000],
      ["seaFreight", 38000],
      ["duty", 0],
      ["transport", 0],
    ]);
  });

  it("totals the goods credits and averages the rate over the rated ones", () => {
    const slice = { entryType: "payment" as const, paymentId: null, advanceEntryId: null, mode: null, reference: null, memoPo: null };
    const payments = [
      { ...slice, entryId: "e1", entryDate: "2026-08-05", amount: 70000, exchangeRate: 12, amountInr: 840000 },
      { ...slice, entryId: "e2", entryDate: "2026-08-26", amount: 10000, exchangeRate: 14, amountInr: 140000 },
    ];
    expect(convertPayments(payments)).toEqual({ totalCny: 80000, totalInr: 980000, averageRate: 12.25 });
    expect(convertPayments([]).averageRate).toBe(0);
    // A legacy credit with no rate adds its amount but no INR, and stays out of the average.
    const unrated = { ...slice, entryId: "e3", entryDate: "2026-09-01", amount: 500, exchangeRate: null, amountInr: null };
    expect(convertPayments([...payments, unrated])).toEqual({ totalCny: 80500, totalInr: 980000, averageRate: 12.25 });
  });

  it("adds each team's pieces and cost over the orders, in team order, leaving out teams with no stock", () => {
    const teams = [
      { id: "t1", name: "Retail team" },
      { id: "t2", name: "Wholesale team" },
      { id: "t3", name: "Online team" },
    ];
    const rows = [
      row({ teams: [{ teamId: "t3", team: "Online team", pieces: 40, costInr: 16180 }] }),
      row({ teams: [{ teamId: "t1", team: "Retail team", pieces: 60, costInr: 24270 }, { teamId: "t3", team: "Online team", pieces: 10, costInr: 1325 }] }),
    ];
    expect(costByTeam(rows, teams)).toEqual([
      { teamId: "t1", team: "Retail team", pieces: 60, costInr: 24270, perPieceInr: 404.5 },
      { teamId: "t3", team: "Online team", pieces: 50, costInr: 17505, perPieceInr: 350.1 },
    ]);
  });

  it("keeps the stock of a team deactivated since, after the active teams", () => {
    // The team options list active teams only; "Export team" was deactivated after it received goods.
    const teams = [{ id: "t1", name: "Retail team" }];
    const rows = [row({ teams: [{ teamId: "t9", team: "Export team", pieces: 20, costInr: 8000 }, { teamId: "t1", team: "Retail team", pieces: 10, costInr: 4000 }] })];
    expect(costByTeam(rows, teams).map(({ team, pieces }) => [team, pieces])).toEqual([
      ["Retail team", 10],
      ["Export team", 20],
    ]);
  });

  it("shows only the filtered team, whose orders are the only complete ones", () => {
    const rows = [row({ teams: [{ teamId: "t1", team: "Retail team", pieces: 10, costInr: 4000 }, { teamId: "t2", team: "Wholesale team", pieces: 5, costInr: 2000 }] })];
    expect(costByTeam(rows, [], "t1").map(({ team }) => team)).toEqual(["Retail team"]);
  });

  it("lists POs as the KPI sub-lines show them", () => {
    expect(listPos([])).toBe("");
    expect(listPos(["PO-2028"])).toBe("PO-2028");
    expect(listPos(["PO-2028", "PO-2019"])).toBe("PO-2028 and PO-2019");
    expect(listPos(["PO-1", "PO-2", "PO-3"])).toBe("PO-1, PO-2 and PO-3");
    expect(listPos(["PO-1", "PO-2", "PO-3", "PO-4", "PO-5"])).toBe("PO-1, PO-2 and 3 more");
  });

  it("search: PO, main item or supplier, any case, trimmed; an empty search keeps every order (same array)", () => {
    const rows = [
      row({ orderId: "a", po: "PO-2028" }),
      row({ orderId: "b", po: "PO-11218", item: "Cotton shirts", supplier: { id: "s2", name: "Foshan Garments" } }),
    ];
    expect(searchOrders(rows, "  ")).toBe(rows);
    expect(searchOrders(rows, "po-112").map((r) => r.orderId)).toEqual(["b"]);
    expect(searchOrders(rows, "DENIM").map((r) => r.orderId)).toEqual(["a"]);
    expect(searchOrders(rows, " foshan ").map((r) => r.orderId)).toEqual(["b"]);
    expect(searchOrders(rows, "PO-")).toHaveLength(2);
    expect(searchOrders(rows, "nothing")).toEqual([]);
  });
});
