import { PageContainer } from "@/components/layout/page-header";
import { RouteTabs } from "@/components/layout/route-tabs";
import { Card, DownloadBar, Filters, Kpis, PageSkeleton, Table } from "@/components/shared/page-skeleton";
import { LEDGER_TABS } from "@/features/supplier-ledger/ledger-logic";

// Supplier accounts (ledger-overview-screen.tsx): four KPI cards and the accounts card (filter, 53 px rows, pager).
export default function Loading() {
  return (
    <PageSkeleton title="Supplier ledger" actions={<DownloadBar />} tabs={<RouteTabs tabs={LEDGER_TABS} label="Supplier ledger views" />}>
      <PageContainer>
        <Kpis count={4} />
        <Card>
          <Filters widths={[200]} className="mt-3" />
          <Table rows={10} pager className="mt-3" />
        </Card>
      </PageContainer>
    </PageSkeleton>
  );
}
