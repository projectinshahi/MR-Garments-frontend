import { describe, expect, it } from "vitest";
import { z } from "zod";

import { isId } from "./filters";

describe("isId", () => {
  it("accepts exactly what z.uuid() accepts", () => {
    const values = [
      "bd723ed9-4b3e-43d5-8ec2-76c5473cfa68",
      "BD723ED9-4B3E-43D5-8EC2-76C5473CFA68",
      "0190f5a8-7b1c-7def-9a01-23456789abcd",
      "00000000-0000-0000-0000-000000000000",
      "ffffffff-ffff-ffff-ffff-ffffffffffff",
      "bd723ed9-4b3e-03d5-8ec2-76c5473cfa68",
      "bd723ed9-4b3e-93d5-8ec2-76c5473cfa68",
      "bd723ed9-4b3e-43d5-0ec2-76c5473cfa68",
      "bd723ed94b3e43d58ec276c5473cfa68",
      "bd723ed9-4b3e-43d5-8ec2-76c5473cfa6",
      " bd723ed9-4b3e-43d5-8ec2-76c5473cfa68",
      "not-an-id",
      "",
    ];
    for (const value of values) expect(isId(value), value).toBe(z.uuid().safeParse(value).success);
    expect(isId(null)).toBe(false);
  });
});
