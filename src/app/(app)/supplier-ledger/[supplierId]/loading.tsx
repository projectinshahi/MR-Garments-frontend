import { PageContainer } from "@/components/layout/page-header";
import { Bar, Card, DownloadBar, Filters, Kpis, PageSkeleton, Table, TitleSkeleton } from "@/components/shared/page-skeleton";

// One supplier's statement (supplier-ledger-screen.tsx): the name comes with the data, so the title is a bar under the
// real breadcrumb; the balance card, then the sections card (tab strip, filter, 53 px rows, pager).
export default function Loading() {
  return (
    <PageSkeleton
      title={<TitleSkeleton />}
      parent={{ label: "Supplier ledger", href: "/supplier-ledger" }}
      label="Loading supplier ledger"
      actions={
        <>
          <DownloadBar />
          <Bar height={34} className="w-[38px] sm:w-[130px]" />
          <Bar height={34} className="w-[34px] sm:w-[154px]" />
        </>
      }
    >
      <PageContainer>
        <Kpis count={1} />
        <Card title={false}>
          <Bar height={43} className="w-full rounded-md" />
          <Filters widths={[200]} className="mt-3" />
          <Table rows={10} pager className="mt-3" />
        </Card>
      </PageContainer>
    </PageSkeleton>
  );
}
