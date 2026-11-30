import { format, parseISO } from "date-fns";

import { BarChart } from "@/components/shared/bar-chart";
import { Callout, KpiCard, KpiRow, SectionCard } from "@/components/shared/cards";
import { EmptyState } from "@/components/shared/states";
import { formatINR, formatNumber, formatQty, formatShortDate } from "@/lib/formatters";

import type { DeliveriesPerDayReport, LandedCostByMonthReport, ReportPage } from "./data/queries";
import { LandedCostChart } from "./report-charts";
import { reportFile } from "./report-files";
import { CardSubtitle, Footnote } from "./report-notes";
import { few, orDash, plural, ReportFrame } from "./report-screens";
import { MonthTable } from "./report-widgets";

// The two reports that draw a chart (34, 38), apart from the other four (report-screens.tsx) so only these pages load
// recharts.

/** "Thu 1" */
const dayLabel = (date: string) => format(parseISO(date), "EEE d");

/** 13.2 Deliveries per day (34_13.2_Deliveries_per_day.jpeg). */
export function DeliveriesPerDayScreen({ page }: { page: ReportPage<DeliveriesPerDayReport> }) {
  const { data } = page;
  const busiest = data.busiest;
  return (
    <ReportFrame title="Deliveries per day" page={page} file={reportFile("deliveries-per-day", data, page.today)} period={false}>
      <KpiRow gap="sm">
        <KpiCard size="xs" label="Due next 7 days" value={formatNumber(data.dueNext7)} sub={`from ${plural(data.suppliersNext7, "supplier")}`} />
        <KpiCard size="xs" label="Due next 14 days" value={formatNumber(data.dueNext14)} sub={`${formatShortDate(data.from)} to ${formatShortDate(data.to)}`} />
        <KpiCard
          size="xs"
          label="Busiest day"
          value={busiest ? few(busiest.dates.map(dayLabel), " · ") : "–"}
          sub={busiest ? `${plural(busiest.count, "delivery", "deliveries")}${busiest.dates.length > 1 ? " each" : ""}` : "nothing due"}
        />
        <KpiCard size="xs" label="Days with none" value={formatNumber(data.daysWithNone)} sub="in next 14 days" />
      </KpiRow>
      <SectionCard title="Deliveries due per day" titleGap="none" className="pb-[26.5px]">
        <CardSubtitle>
          Next 14 days, {formatShortDate(data.from)} to {format(parseISO(data.to), "d MMM yyyy")}
        </CardSubtitle>
        {data.dueNext14 === 0 ? (
          <EmptyState title="No deliveries due in the next 14 days." />
        ) : (
          <div className="overflow-x-auto">
            <BarChart
              size="sm"
              label="Deliveries due per day, next 14 days"
              data={data.days.map((day) => ({ label: dayLabel(day.date), value: day.count }))}
              className="mt-[80px] h-[176px] min-w-[560px] px-[3px]"
            />
          </div>
        )}
      </SectionCard>
      <Footnote>Late deliveries ({data.late}) are not in this chart. See the Delivery Calendar.</Footnote>
    </ReportFrame>
  );
}

/** 13.6 Landed cost by month (38_13.6_Landed_cost_by_month.jpeg). */
export function LandedCostByMonthScreen({ page }: { page: ReportPage<LandedCostByMonthReport> }) {
  const { data } = page;
  const { totals, biggest } = data;
  return (
    <ReportFrame title="Landed cost by month" page={page} file={reportFile("landed-cost-by-month", data, page.today)}>
      <KpiRow gap="sm">
        <KpiCard size="xs" label="Landed cost, all months" value={formatINR(totals.landedCostInr)} sub={formatQty(totals.pieces, "pcs")} />
        <KpiCard
          size="xs"
          label="Biggest month"
          value={biggest ? format(parseISO(`${biggest.month}-01`), "MMMM") : "–"}
          sub={biggest ? formatINR(biggest.landedCostInr) : "no finished orders"}
        />
        <KpiCard size="xs" label="Average per piece" value={orDash(totals.perPieceInr, (n) => formatINR(n, 2))} sub="all months" />
      </KpiRow>
      {totals.orders === 0 ? (
        <EmptyState title="No finished orders yet." description="An order counts here once all its costs are entered and its goods are in the warehouse." />
      ) : (
        <div className="grid gap-(--page-gap) lg:grid-cols-2">
          <SectionCard title="Landed cost by month" titleGap="none">
            <LandedCostChart months={data.months} className="mt-[22px] h-[269px]" />
          </SectionCard>
          <div className="flex min-w-0 flex-col gap-(--page-gap)">
            <SectionCard title="By month" titleGap="none" className="pb-[19.5px]">
              <div className="mt-3">
                <MonthTable months={data.months} totals={totals} />
              </div>
            </SectionCard>
            <Callout size="sm" className="py-[10.75px]">Month = the month the goods were received in the India warehouse.</Callout>
          </div>
        </div>
      )}
    </ReportFrame>
  );
}
