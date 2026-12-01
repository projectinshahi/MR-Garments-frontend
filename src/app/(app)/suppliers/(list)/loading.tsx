import { PageContainer } from "@/components/layout/page-header";
import { RouteTabs } from "@/components/layout/route-tabs";
import { Bar, Kpis, PageSkeleton, SearchBar, Table, TodayBar } from "@/components/shared/page-skeleton";
import { SUPPLIER_TABS } from "@/features/suppliers/suppliers-logic";

// Suppliers (suppliers-frame.tsx): the five KPI cards above the tab bar, then the Supplier List card (toolbar, five
// 69 px rows, pager). Performance and Analytics show the same frame.
export default function Loading() {
  return (
    <PageSkeleton title="Suppliers" actions={<><SearchBar /><TodayBar phone /></>}>
      <PageContainer className="flex-none pb-0">
        <Kpis count={5} height={104} className="grid-cols-1 sm:grid-cols-2 md:grid-flow-row lg:grid-cols-3 min-[90rem]:grid-cols-5" />
      </PageContainer>
      <div className="mt-(--page-gap)">
        <RouteTabs tabs={SUPPLIER_TABS} label="Supplier sections" />
      </div>
      <PageContainer>
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex h-[72px] items-center justify-between gap-3 px-5">
            <Bar width={130} height={22} />
            <Bar width={320} className="max-sm:hidden" />
          </div>
          <Table rows={5} row={69} pager className="rounded-none border-0 border-t" />
        </div>
      </PageContainer>
    </PageSkeleton>
  );
}
