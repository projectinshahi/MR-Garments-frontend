import { PageContainer } from "@/components/layout/page-header";
import { RouteTabs } from "@/components/layout/route-tabs";
import { Bar, DownloadBar, Filters, PageSkeleton, Table } from "@/components/shared/page-skeleton";
import { ORDER_LIST_TABS } from "@/features/orders/orders-frame";

// All orders, Pending and Closed (orders-frame.tsx): the header, the tab bar, the filter row and ten 58 px rows with
// the pager. A tab switch keeps the header and tabs and shows only the body's shape.
export default function Loading() {
  return (
    <PageSkeleton
      title="Orders"
      actions={<><DownloadBar /><Bar width={110} height={34} /></>}
      tabs={<RouteTabs tabs={ORDER_LIST_TABS} label="Orders lists" />}
    >
      <PageContainer>
        <div className="flex flex-col gap-4">
          <Filters widths={[290, 143, 170]} />
          <Table rows={10} row={58} pager />
        </div>
      </PageContainer>
    </PageSkeleton>
  );
}
