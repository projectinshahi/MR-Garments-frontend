import { PageContainer } from "@/components/layout/page-header";
import { Bar, Card, DownloadBar, Kpis, PageSkeleton, SearchBar, Table } from "@/components/shared/page-skeleton";

// Deposits & Payments (payments-view.tsx): four KPI cards, the Payments card (five 73 px rows and the pager), then
// Payments by order beside the selected order's card.
export default function Loading() {
  return (
    <PageSkeleton title="Payments" actions={<><SearchBar /><DownloadBar /><Bar width={152} height={34} /></>}>
      <PageContainer>
        <Kpis count={4} />
        <Card>
          <Table rows={5} row={73} pager className="mt-2.5" />
        </Card>
        <div className="grid items-start gap-(--page-gap) lg:grid-cols-[1.6fr_1fr]">
          <Card height={798} className="pt-3.5 pb-[18px]">
            <Table rows={10} row={58} head={44} pager className="mt-4" />
          </Card>
          <Card height={466} className="pt-3.5 pb-[18px]" />
        </div>
      </PageContainer>
    </PageSkeleton>
  );
}
