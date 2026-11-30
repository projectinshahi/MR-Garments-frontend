import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { KpiCard, KpiRow, SectionCard } from "@/components/shared/cards";
import { ProgressBar } from "@/components/shared/progress";
import { EmptyState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { formatINR, formatMoneyList, formatNumber, formatShortDate } from "@/lib/formatters";
import { STAGES } from "@/types/domain";

import { ContainersGantt } from "./containers-gantt";
import { filterLabel } from "./data/filters";
import type {
  ContainersTimelineReport,
  OrderedVsReceivedReport,
  OrderStatusReport,
  PaymentsPerSupplierReport,
  ReportPage,
} from "./data/queries";
import { ReportDownload } from "./report-actions";
import { type ReportFile, reportFile } from "./report-files";
import { CardSubtitle, Footnote } from "./report-notes";
import { LateOrdersTable, ReceivedTable, SupplierPaymentsTable } from "./report-widgets";

// The six reports (33–38), the four without a chart here (13.2 and 13.6 are in report-chart-screens.tsx, so these
// pages load no chart library): breadcrumb "Reports / <title>" (back to the hub with the same filters), the filters in a
// pill when set, export buttons, xs KPI tiles and the report body. Each export holds the report's tables as shown
// (report-files.ts).

type Filtered = { filter: { from: string | null; supplier: string | null } };

export const plural = (count: number, noun: string, nouns = `${noun}s`) => `${count} ${count === 1 ? noun : nouns}`;
/** Up to three items joined, then "+N". */
export const few = (list: string[], separator: string) => (list.length > 3 ? `${list.slice(0, 3).join(separator)} +${list.length - 3}` : list.join(separator));
export const orDash = (value: number | null, show: (value: number) => string) => (value === null ? "–" : show(value));

type FrameProps = { title: string; page: ReportPage<Filtered>; file: ReportFile; period?: boolean; children: React.ReactNode };

/** `period={false}`: the report ignores the period (13.2 always shows the next 14 days), so its pill leaves it out. */
export function ReportFrame({ title, page, file, period = true, children }: FrameProps) {
  const label = filterLabel(period ? page.data.filter : { ...page.data.filter, from: null });
  return (
    <>
      <PageHeader
        title={title}
        parent={{ label: "Reports", href: `/reports${page.query}` }}
        titleAddon={label ? <StatusPill tone="neutral">{label}</StatusPill> : undefined}
        actions={<ReportDownload file={file} />}
      />
      <PageContainer>{children}</PageContainer>
    </>
  );
}

/** 13.1 Order status (33_13.1_Order_status.jpeg). */
export function OrderStatusScreen({ page }: { page: ReportPage<OrderStatusReport> }) {
  const { data } = page;
  const max = Math.max(...data.stageCounts);
  return (
    <ReportFrame title="Order status" page={page} file={reportFile("order-status", data, page.today)}>
      <KpiRow gap="sm">
        <KpiCard size="xs" label="Active orders" value={formatNumber(data.total)} sub={`across ${STAGES.length} stages`} />
        <KpiCard size="xs" label="Late orders" value={formatNumber(data.late.length)} sub="need follow-up" tone="danger" />
        <KpiCard size="xs" label="Finished this month" value={formatNumber(data.finishedThisMonth)} sub="reached the warehouse" />
        <KpiCard size="xs" label="Average order time" value={orDash(data.averageOrderDays, (n) => plural(n, "day"))} sub="order to warehouse" />
      </KpiRow>
      {data.total === 0 ? (
        <EmptyState title="No orders yet." />
      ) : (
        <div className="grid gap-(--page-gap) lg:grid-cols-2">
          <SectionCard title="Orders by stage" titleGap="none" className="pb-[18.5px]">
            <ul className="mt-3">
              {data.stageCounts.map((count, index) => {
                const label = `${index + 1}. ${STAGES[index]}`;
                return (
                  <li key={label} className="grid h-[34px] grid-cols-[minmax(0,202px)_minmax(0,1fr)_62px] items-center text-sm">
                    <span>{label}</span>
                    <ProgressBar value={count} max={max} label={label} className="h-5" />
                    <span className="text-right font-bold">{formatNumber(count)}</span>
                  </li>
                );
              })}
            </ul>
          </SectionCard>
          <SectionCard title="Late orders" titleGap="none" className="min-w-0">
            <div className="mt-3">{data.late.length ? <LateOrdersTable rows={data.late} /> : <EmptyState title="No late orders." />}</div>
          </SectionCard>
        </div>
      )}
    </ReportFrame>
  );
}

/** 13.3 Ordered vs received (35_13.3_Ordered_vs_received.jpeg). */
export function OrderedVsReceivedScreen({ page }: { page: ReportPage<OrderedVsReceivedReport> }) {
  const { data } = page;
  return (
    <ReportFrame title="Ordered vs received" page={page} file={reportFile("ordered-vs-received", data, page.today)}>
      <KpiRow gap="sm">
        <KpiCard size="xs" label="Orders checked" value={formatNumber(data.ordersChecked)} sub="received in China" />
        <KpiCard size="xs" label="Orders with a shortage" value={formatNumber(data.shortPos.length)} sub={few(data.shortPos, " · ") || "none"} tone="danger" />
        <KpiCard size="xs" label="Value of shortages" value={formatMoneyList(data.shortValueByCurrency)} sub="taken off supplier payments" />
        <KpiCard size="xs" label="Orders received in full" value={formatNumber(data.fullOrders)} sub="no shortage" />
      </KpiRow>
      <div className="min-w-0">{data.lines.length ? <ReceivedTable lines={data.lines} /> : <EmptyState title="No orders received in China yet." />}</div>
    </ReportFrame>
  );
}

/** 13.4 Containers timeline (36_13.4_Containers_timeline.jpeg). */
export function ContainersTimelineScreen({ page }: { page: ReportPage<ContainersTimelineReport> }) {
  const { data } = page;
  return (
    <ReportFrame title="Containers timeline" page={page} file={reportFile("containers-timeline", data, page.today)}>
      <KpiRow gap="sm">
        <KpiCard size="xs" label="Active containers" value={formatNumber(data.active)} />
        <KpiCard size="xs" label="Arriving in 7 days" value={formatNumber(data.arrivingIn7Days.length)} sub={few(data.arrivingIn7Days.map(formatShortDate), " · ")} />
        <KpiCard size="xs" label="Average sea time" value={orDash(data.averageSeaDays, (n) => plural(n, "day"))} sub="loaded to arrival" />
        <KpiCard size="xs" label="Next arrival" value={data.nextArrival ? formatShortDate(data.nextArrival.date) : "–"} sub={data.nextArrival?.number} />
      </KpiRow>
      <SectionCard title="Container timeline" titleGap="none" className="pb-[15px]">
        <CardSubtitle>From the day of loading to arrival in India</CardSubtitle>
        {data.containers.length ? (
          <ContainersGantt data={data} today={page.today} />
        ) : (
          <EmptyState title="No containers in this period." />
        )}
      </SectionCard>
    </ReportFrame>
  );
}

/** 13.5 Payments per supplier (37_13.5_Payments_per_supplier.jpeg). */
export function PaymentsPerSupplierScreen({ page }: { page: ReportPage<PaymentsPerSupplierReport> }) {
  const { data } = page;
  const totals = data.totalsByCurrency;
  // Order-currency totals one per currency ("¥5,800 · $200"); INR and order counts add up.
  const each = (pick: (total: (typeof totals)[number]) => number) => formatMoneyList(totals.map((total) => ({ currency: total.currency, amount: pick(total) })));
  const sum = (pick: (total: (typeof totals)[number]) => number) => totals.reduce((total, row) => total + pick(row), 0);
  return (
    <ReportFrame title="Payments per supplier" page={page} file={reportFile("payments-per-supplier", data, page.today)}>
      <KpiRow gap="sm">
        <KpiCard size="xs" label="Order value (received)" value={each((t) => t.orderValueCny)} sub={plural(sum((t) => t.orders), "open order")} />
        <KpiCard size="xs" label="Settled so far" value={each((t) => t.settledCny)} sub={`${formatINR(sum((t) => t.paidInr))} paid at payment-day rates`} />
        <KpiCard size="xs" label="Payable to suppliers" value={each((t) => t.payableCny)} sub={`next 30 days ${formatMoneyList(data.dueNext30ByCurrency)} due`} />
      </KpiRow>
      <div className="min-w-0">
        {data.suppliers.length ? <SupplierPaymentsTable rows={data.suppliers} totals={totals} query={page.query} /> : <EmptyState title="No open orders." />}
      </div>
      {/* "Paid payments page" is plain text: that page is not designed. */}
      <Footnote>
        Open orders only; the supplier balance is the whole ledger account (payments less every order&apos;s value), held accounts left out of the totals.
        {data.finishedPos.length ? ` Finished orders (${few(data.finishedPos, ", ")}) are in the Paid payments page.` : null}
      </Footnote>
    </ReportFrame>
  );
}
