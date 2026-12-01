import { PageContainer } from "@/components/layout/page-header";
import { Bar, DownloadBar, Filters, Kpis, PageSkeleton, SearchBar, Table } from "@/components/shared/page-skeleton";

// Containers (containers-list-screen.tsx): the filters and status chips, four KPI cards and the 61 px rows (no pager).
export default function Loading() {
  return (
    <PageSkeleton title="Containers" actions={<><SearchBar /><DownloadBar /><Bar width={138} height={34} /></>}>
      <PageContainer>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Filters widths={[100, 100]} />
          <Bar width={440} height={32} className="max-w-full" />
        </div>
        <Kpis count={4} />
        <Table rows={10} row={61} />
      </PageContainer>
    </PageSkeleton>
  );
}
