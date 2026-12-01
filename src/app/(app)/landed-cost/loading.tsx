import { PageContainer } from "@/components/layout/page-header";
import { Bar, Card, DownloadBar, Kpis, PageSkeleton, Table } from "@/components/shared/page-skeleton";

// Landed Cost (landed-cost-screen.tsx): three KPI cards, the by-order card (ten 58 px rows, pager) and the selected
// order's two cards.
export default function Loading() {
  return (
    <PageSkeleton title="Landed Cost" actions={<><Bar width={231} className="hidden sm:block" /><DownloadBar /></>}>
      <PageContainer>
        <Kpis count={3} height={109.5} />
        <Card className="px-[18px] pb-[15px]">
          <Table rows={10} row={58} head={44} pager className="mt-3" />
        </Card>
        <div className="grid gap-(--page-gap) lg:grid-cols-2">
          <Card height={262} />
          <Card height={262} />
        </div>
      </PageContainer>
    </PageSkeleton>
  );
}
