import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import type { RouteTab } from "@/components/layout/route-tabs";
import { TodayPill } from "@/components/shared/cards";
import { CalendarDownload } from "@/features/calendar/calendar-download";
import { CalendarProvider } from "@/features/calendar/calendar-view";
import { CalendarTabs, ParamSelect } from "@/features/calendar/controls";
import { getCalendar } from "@/features/calendar/data/queries";
import { supplierOptions } from "@/features/calendar/deliveries";

export const metadata: Metadata = { title: "Delivery Calendar" };

// D6: every calendar view shows the Month, Week and List tabs, although the Month reference (18) has none. The tabs
// and the Supplier select keep the URL filters (?supplier=, ?range=); see features/calendar/params.ts. CAL-1 is loaded
// here only: the views filter it by the URL on the client (features/calendar/calendar-view.tsx).
const TABS: RouteTab[] = [
  { href: "/calendar", label: "Month", chip: "a" },
  { href: "/calendar/week", label: "Week", chip: "b" },
  { href: "/calendar/list", label: "List", chip: "c" },
];

export default async function CalendarLayout({ children }: LayoutProps<"/calendar">) {
  const data = await getCalendar();
  const { deliveries, today } = data;
  return (
    <CalendarProvider data={data}>
      <PageHeader
        title="Delivery Calendar"
        actions={
          <>
            <ParamSelect param="supplier" label="Supplier" options={supplierOptions(deliveries)} className="h-[38px]" />
            <CalendarDownload deliveries={deliveries} today={today} />
            {/* On a phone the title needs the room: the date pill gives way to the download. */}
            <span className="max-sm:hidden">
              <TodayPill size="sm" today={today} />
            </span>
          </>
        }
      />
      <CalendarTabs tabs={TABS} />
      {children}
    </CalendarProvider>
  );
}
