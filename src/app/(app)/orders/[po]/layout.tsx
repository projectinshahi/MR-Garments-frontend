import { Suspense } from "react";

import { OrderDetailFrame, OrderFrameSkeleton } from "@/features/order-detail/shared/order-detail-frame";

// Any PO, known only at request time (ORD-4): params stay behind Suspense, so the build prerenders just the shell. Its
// fallback is the frame's shape, which a navigation from another page shows at once (the PO comes from the URL).
export default function OrderDetailLayout({ children, params }: LayoutProps<"/orders/[po]">) {
  return (
    <Suspense fallback={<OrderFrameSkeleton />}>
      <OrderDetailFrame params={params}>{children}</OrderDetailFrame>
    </Suspense>
  );
}
