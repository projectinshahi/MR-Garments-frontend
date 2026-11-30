import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { SESSION_ENDED_URL } from "@/config/navigation";

import { toApiError } from "./errors";

// Server-side API calls for Server Components. Forwards the browser's cookies to the API. Reading cookies makes the
// caller dynamic: render it inside a <Suspense> boundary (route loading.tsx counts). Coordinator-owned.

export const API_URL = process.env.API_URL ?? "http://localhost:4000";

/**
 * GET from the API. A 401 means the session ended: sign-in with M4 (E6), not the error page. Client navigations reach
 * the page without the proxy's session check, so this is where they find out.
 */
export async function apiGet<T>(path: string): Promise<T> {
  const cookieHeader = (await cookies()).toString();
  const response = await fetch(`${API_URL}/api/v1${path}`, { headers: { cookie: cookieHeader }, cache: "no-store" });
  if (response.status === 401) redirect(SESSION_ENDED_URL);
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}
