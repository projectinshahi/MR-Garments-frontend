import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { SESSION_COOKIE, SESSION_ENDED_URL } from "@/config/navigation";

import { API_URL } from "./api/server";
import type { Me } from "./api/types";

/**
 * The signed-in user from ME-1. Without a session cookie, or when ME-1 answers 401, the session has ended: this goes
 * to sign-in with M4 (E6). The proxy checks the session on page loads only, so on a client navigation this (or any
 * apiGet) is the check. Reads cookies, so callers render inside a <Suspense> boundary. Cached per request: every
 * component asking during one render shares one call. Coordinator-owned.
 */
export const getMe = cache(async (): Promise<Me> => {
  const jar = await cookies();
  if (!jar.has(SESSION_COOKIE)) redirect(SESSION_ENDED_URL);
  const response = await fetch(`${API_URL}/api/v1/me`, { headers: { cookie: jar.toString() }, cache: "no-store" });
  if (response.status === 401) redirect(SESSION_ENDED_URL);
  if (!response.ok) throw new Error(`GET /api/v1/me failed with ${response.status}`);
  return (await response.json()) as Me;
});
