import { OrderTabSkeleton } from "@/features/order-detail/shared/order-detail-frame";

// A tab switch keeps the order's header and tab bar (the layout) and shows the tab body's shape until it arrives.
export default function Loading() {
  return <OrderTabSkeleton />;
}
