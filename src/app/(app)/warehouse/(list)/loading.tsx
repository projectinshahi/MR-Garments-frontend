import { PageContainer } from "@/components/layout/page-header";
import { Bar, DownloadBar, Filters, Kpis, PageSkeleton, SearchBar, Table } from "@/components/shared/page-skeleton";

// Warehouse (warehouse-list-screen.tsx): the warehouse, team and period filters, four KPI cards, ten 65 px rows with
// the totals row and the pager.
export default function Loading() {
  return (
    <PageSkeleton title="Warehouse" actions={<><SearchBar /><DownloadBar /><Bar width={145} height={34} /></>}>
      <PageContainer>
        <Filters widths={[145, 100, 121]} />
        <Kpis count={4} />
        <Table rows={10} row={65} foot pager />
      </PageContainer>
    </PageSkeleton>
  );
}
