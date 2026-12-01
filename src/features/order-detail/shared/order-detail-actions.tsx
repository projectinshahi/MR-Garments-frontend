"use client";

import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";

import { preloadOn, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import { orderHref } from "@/components/shared/po-link";
import { Button } from "@/components/ui/button";
import { DeleteOrderButton } from "@/features/orders/delete-order";
import type { EditableOrder, ItemOption } from "@/features/orders/edit-order-dialog";
import { decodePath } from "@/lib/utils";

// The Edit order dialog (zod, react-hook-form and the order form's rules) loads on demand: when the browser is idle,
// on hover or focus of Edit order, or on arrival with ?edit=1. It mounts on the first opening and stays, so it closes
// with its fade-out; it focuses itself, not a field, so mounting later changes no focus.
const loadEditOrder = () => import("@/features/orders/edit-order-dialog");
const EditOrderDialog = dynamic(() => loadEditOrder().then((m) => m.EditOrderDialog), { loading: () => null });

/**
 * The order page's header actions: Delete and Edit order, as the server decided (D1, stage below 6 for Edit). Print
 * order stays hidden (D5: no Printable PO design). `?edit=1` (the orders list's Edit) opens the edit dialog on arrival;
 * reads useSearchParams, so it renders inside the order layout's <Suspense>.
 */
export function OrderDetailActions({
  order,
  supplier,
  items,
  canEdit,
  canDelete,
}: {
  order: EditableOrder;
  supplier: string;
  items: ItemOption[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [editing, setEditing] = useState(false);
  // Only this order's own pages count: Activity keeps other visited orders mounted, hidden. Compared decoded, as the
  // pathname may carry the PO encoded (MR%2F2026%2F001).
  const base = decodePath(orderHref(order.po));
  const path = decodePath(pathname);
  const here = path === base || path.startsWith(`${base}/`);
  const linked = here && params.get("edit") === "1";
  const open = editing || linked;
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  usePreloadWhenIdle(loadEditOrder, canEdit);

  function closeEdit() {
    setEditing(false);
    // Only the URL changes (as Settings closes its dialogs), so a reload or Back doesn't open it again.
    if (linked) window.history.replaceState(null, "", pathname);
  }

  return (
    <>
      {canDelete ? <DeleteOrderButton po={order.po} supplier={supplier} /> : null}
      {canEdit ? (
        <>
          {/* On a phone the label shortens to "Edit", so the PO title isn't truncated; the name stays "Edit order". */}
          <Button aria-label="Edit order" onClick={() => setEditing(true)} {...preloadOn(loadEditOrder)}>
            Edit<span className="max-sm:hidden"> order</span>
          </Button>
          {opened ? <EditOrderDialog order={order} items={items} open={open} onClose={closeEdit} /> : null}
        </>
      ) : null}
    </>
  );
}
