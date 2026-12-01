import { PageContainer } from "@/components/layout/page-header";
import { Bar, DownloadBar, Filters, Kpis, PageSkeleton, SearchBar, Table } from "@/components/shared/page-skeleton";

// Receiving (China) (receiving-list-screen.tsx): the filters and status chips, four KPI cards, ten 53 px rows, pager.
export default function Loading() {
  return (
    <PageSkeleton title="Receiving (China)" actions={<><SearchBar /><DownloadBar /><Bar width={140} height={34} /></>}>
      <PageContainer>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Filters widths={[110, 110]} />
          <Bar width={274} height={32} />
        </div>
        <Kpis count={4} />
        <Table rows={10} pager />
      </PageContainer>
    </PageSkeleton>
  );
}
