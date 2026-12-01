import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { RouteTabs, type RouteTab } from "@/components/layout/route-tabs";
import { Bar, Card, DownloadBar, PageSkeleton, SkeletonBody, TabsSkeleton, TitleSkeleton } from "@/components/shared/page-skeleton";
import { ParamTitle } from "@/components/shared/param-title";
import { orderHref } from "@/components/shared/po-link";
import { StatusPill } from "@/components/shared/status-pill";
import { getOrderDetail, type OrderView } from "@/features/order-detail/data/queries";
import { OrderDetailActions } from "@/features/order-detail/shared/order-detail-actions";
import { OrderReportDownload } from "@/features/order-detail/shared/order-report-download";
import { getActiveItems } from "@/features/orders/data/queries";
import { isEditableStage, orderPermissions } from "@/features/orders/order-permissions";
import { getMe } from "@/lib/session";

// Clearing & transport, Warehouse, Cost and History are hidden: ORD-4 has no per-order section for them yet (the stage
// screens record clearing, transport and warehouse per container since wave 3).
// Payments, Receiving and Containers show only when ORD-4 gives the section (the user may view it). Report (RPT-O1,
// docs/phase2-contracts.md 4.3) is always shown: the API nulls the sections the user can't see.
const TABS: { segment: string; label: string; chip: string; section?: "payments" | "receipts" | "containers" }[] = [
  { segment: "", label: "Overview", chip: "a" },
  { segment: "/items", label: "Items", chip: "b" },
  { segment: "/payments", label: "Payments", chip: "c", section: "payments" },
  { segment: "/receiving", label: "Receiving", chip: "d", section: "receipts" },
  { segment: "/containers", label: "Containers", chip: "e", section: "containers" },
  { segment: "/report", label: "Report", chip: "f" },
];

/**
 * Header ("Orders / PO-2028", with Delete and Edit order for those allowed; Print order stays hidden, D5) and the tabs this user may
 * open, shared by the order-detail tabs.
 */
export async function OrderDetailFrame({ params, children }: { params: Promise<{ po: string }>; children: React.ReactNode }) {
  const { po } = await params;
  // Only an editor needs the item choices (ORD-2): asked for alongside ORD-4, used only if the order is still editable.
  const editorItems = getMe().then((me) => (orderPermissions(me).canEdit ? getActiveItems() : []));
  editorItems.catch(() => {}); // a failure counts only where it is awaited below
  const [order, me] = await Promise.all([getOrderDetail(po), getMe()]);
  if (!order) notFound();
  const permissions = orderPermissions(me);
  const canEdit = permissions.canEdit && isEditableStage(order.stage);
  const items = canEdit ? await editorItems : [];
  const { stage, orderDate, deliveryDate, currency, depositRequiredCny, terms, held, lines } = order;
  const tabs: RouteTab[] = TABS.filter((tab) => !tab.section || order[tab.section] !== null).map((tab) => ({
    href: `${orderHref(order.po)}${tab.segment}`,
    label: tab.label,
    chip: tab.chip,
  }));

  return (
    <>
      <PageHeader
        title={order.po}
        parent={{ label: "Orders", href: "/orders" }}
        actions={
          <>
            <OrderReportDownload po={order.po} />
            <OrderDetailActions
              order={{ po: order.po, stage, orderDate, deliveryDate, currency, depositRequiredCny, terms, held, lines }}
              supplier={order.supplier.name}
              items={items}
              canEdit={canEdit}
              canDelete={permissions.canDelete}
            />
          </>
        }
      />
      <RouteTabs tabs={tabs} label="Order sections" />
      {/* Switching tabs keeps this header and tab bar; the tab's own loading UI is orders/[po]/loading.tsx. */}
      {children}
    </>
  );
}

/**
 * The frame while the order loads (the order layout's fallback): "Orders / PO-…" (the PO from the URL), the actions'
 * and the tab bar's shapes, and the tab body's.
 */
export function OrderFrameSkeleton() {
  return (
    <PageSkeleton
      title={
        <Suspense fallback={<TitleSkeleton />}>
          <ParamTitle name="po" />
        </Suspense>
      }
      parent={{ label: "Orders", href: "/orders" }}
      label="Loading order"
      actions={<><DownloadBar /><Bar height={36} className="w-[76px] sm:w-[118px]" /></>}
      tabs={<TabsSkeleton widths={[116, 88, 116, 115, 122, 96]} />}
    >
      <OrderTabShape />
    </PageSkeleton>
  );
}

/** One order tab loading (orders/[po]/loading.tsx): the header and tabs stay, the body shows its shape. */
export function OrderTabSkeleton() {
  return (
    <SkeletonBody label="Loading order section">
      <OrderTabShape />
    </SkeletonBody>
  );
}

// Overview's shape (the tab opened first): the summary card, the journey, then three cards.
function OrderTabShape() {
  return (
    <PageContainer>
      <Card height={154} />
      <Card height={163} />
      <div className="grid gap-(--page-gap) lg:grid-cols-3">
        <Card height={247} />
        <Card height={247} />
        <Card height={247} />
      </div>
    </PageContainer>
  );
}

/** The strip above each tab's content: "Denim jeans · Guangzhou Textile Co. · ⟨fact⟩" with the status pill. */
export function OrderContextStrip({ order, fact }: { order: OrderView; fact: string }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 rounded-xl border bg-card px-5 py-3">
      <p className="text-[15px] text-muted-foreground">
        <span className="text-[17px] font-bold text-foreground">{order.item}</span> · {order.supplier.name} · {fact}
      </p>
      <StatusPill tone={order.status.tone}>{order.status.label}</StatusPill>
    </div>
  );
}
