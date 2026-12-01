import { PageContainer } from "@/components/layout/page-header";
import { RouteTabs } from "@/components/layout/route-tabs";
import { Card, DownloadBar, Filters, PageSkeleton, Table } from "@/components/shared/page-skeleton";
import { LEDGER_TABS } from "@/features/supplier-ledger/ledger-logic";

// Deposit milestones (milestones-screen.tsx): one card with the search, the milestone filter and the table.
export default function Loading() {
  return (
    <PageSkeleton title="Supplier ledger" actions={<DownloadBar />} tabs={<RouteTabs tabs={LEDGER_TABS} label="Supplier ledger views" />}>
      <PageContainer>
        <Card>
          <Filters widths={[290, 180]} className="mt-3" />
          <Table rows={10} pager className="mt-3" />
        </Card>
      </PageContainer>
    </PageSkeleton>
  );
}
