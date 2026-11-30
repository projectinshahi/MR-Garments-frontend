// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SESSION_ENDED_URL } from "@/config/navigation";
import { getMe } from "@/lib/session";

import { ApiError } from "./errors";
import { apiGet } from "./server";

// The proxy checks the session on page loads only; on a client navigation or a refresh, apiGet and getMe are the check.
const jar = { cookie: "mrg.sid=s%3Aabc" };
vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => jar.cookie, has: (name: string) => jar.cookie.startsWith(`${name}=`) }),
}));
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));
// getMe is cached per React request; outside a render each call runs.
vi.mock("react", async (actual) => ({ ...(await actual<typeof import("react")>()), cache: <F,>(fn: F) => fn }));

const answer = (status: number, body: unknown = {}) => vi.stubGlobal("fetch", vi.fn(async () => Response.json(body, { status })));

beforeEach(() => {
  jar.cookie = "mrg.sid=s%3Aabc";
  redirect.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("apiGet", () => {
  it("returns the body and forwards the browser's cookies", async () => {
    answer(200, { ok: 1 });
    expect(await apiGet("/orders")).toEqual({ ok: 1 });
    expect(vi.mocked(fetch).mock.calls[0]![1]).toMatchObject({ headers: { cookie: jar.cookie } });
  });

  it("sends an ended session (401) to sign-in with M4, not to the error page", async () => {
    answer(401, { error: { code: "unauthorized", message: "x" } });
    await expect(apiGet("/orders")).rejects.toThrow(`NEXT_REDIRECT ${SESSION_ENDED_URL}`);
  });

  it("throws other failures as ApiError (403 stays the page's to handle)", async () => {
    answer(403, { error: { code: "forbidden", message: "No" } });
    await expect(apiGet("/orders")).rejects.toMatchObject({ status: 403 });
    await expect(apiGet("/orders")).rejects.toBeInstanceOf(ApiError);
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("getMe", () => {
  it("returns ME-1's user", async () => {
    answer(200, { name: "Suresh Menon" });
    expect(await getMe()).toEqual({ name: "Suresh Menon" });
  });

  it("sends a 401 or a missing session cookie to sign-in with M4", async () => {
    answer(401);
    await expect(getMe()).rejects.toThrow(`NEXT_REDIRECT ${SESSION_ENDED_URL}`);
    jar.cookie = "";
    await expect(getMe()).rejects.toThrow(`NEXT_REDIRECT ${SESSION_ENDED_URL}`);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
