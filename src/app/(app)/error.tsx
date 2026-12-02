"use client";

import { usePathname } from "next/navigation";

import { PageError } from "@/components/shared/page-error";
import { ErrorState } from "@/components/shared/states";
import { isActiveItem, MANAGEMENT_NAV } from "@/config/navigation";

/**
 * A page that failed to load: a header naming its section (the sidebar item's title) with Try again under it, or the
 * plain message on a page outside the sidebar. One boundary for every page: an error.tsx per route is one more script
 * per route, and every sidebar link's prefetch fetched its own (measured 2026-12-01: 10 extra requests after each
 * page load). The order page keeps its own (orders/[po]/error.tsx), under the order's header and tabs.
 */
export default function Error({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const pathname = usePathname();
  const item = MANAGEMENT_NAV.flatMap((section) => section.items).find((navItem) => isActiveItem(pathname, navItem));
  return item ? <PageError title={item.title} retry={retry} /> : <ErrorState description="This page failed to load." onRetry={retry} />;
}
