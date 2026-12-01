import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { TodayPill } from "@/components/shared/cards";
import { CalendarDownload } from "@/features/calendar/calendar-download";
import { CalendarProvider } from "@/features/calendar/calendar-view";
import { CalendarTabs, ParamSelect } from "@/features/calendar/controls";
import { getCalendar } from "@/features/calendar/data/queries";
import { supplierOptions } from "@/features/calendar/deliveries";
import { CALENDAR_TABS } from "@/features/calendar/params";

export const metadata: Metadata = { title: "Delivery Calendar" };

// The tabs and the Supplier select keep the URL filters (?supplier=, ?range=); see features/calendar/params.ts. CAL-1
// is loaded here only: the views filter it by the URL on the client (features/calendar/calendar-view.tsx). While it
// loads, the (calendar) group's loading.tsx shows (it sits above this layout, which awaits the data).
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
      <CalendarTabs tabs={CALENDAR_TABS} />
      {children}
    </CalendarProvider>
  );
}
