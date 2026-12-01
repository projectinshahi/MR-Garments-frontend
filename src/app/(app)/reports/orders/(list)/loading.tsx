import { PageContainer } from "@/components/layout/page-header";
import { Bar, DownloadBar, Filters, Kpis, PageSkeleton, Table } from "@/components/shared/page-skeleton";

// Order reports (order-reports-screen.tsx): the search form and its filter row, five KPI cards, ten 77 px rows with
// the pager, and the note under the table.
export default function Loading() {
  return (
    <PageSkeleton title="Order reports" parent={{ label: "Reports", href: "/reports" }} actions={<DownloadBar />}>
      <PageContainer>
        <div className="flex flex-col gap-3">
          <Filters widths={[180, 220, 330, 80, 70]} />
          <Filters widths={[117, 113, 104, 123, 137, 165]} />
        </div>
        <Kpis count={5} height={109.5} className="md:grid-flow-row lg:grid-flow-col" />
        <Table rows={10} row={77} head={76.5} pager />
        <Bar height={32} className="w-full max-w-[720px] rounded-md" />
      </PageContainer>
    </PageSkeleton>
  );
}
