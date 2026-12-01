import type { RouteTab } from "@/components/layout/route-tabs";

// Phase 2 §5: the three orders lists share one header and the All orders · Pending · Closed tab bar. Drawn by the
// lists (orders-frame.tsx) and by their loading UI, which imports this plain module rather than the client frame, so
// the frame's Download report code stays out of the loading UI's bundle.
export const ORDER_LIST_TABS: RouteTab[] = [
  { href: "/orders", label: "All orders", chip: "1" },
  { href: "/orders/pending", label: "Pending", chip: "2" },
  { href: "/orders/closed", label: "Closed", chip: "3" },
];
