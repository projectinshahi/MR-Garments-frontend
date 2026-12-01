import { PageContainer } from "@/components/layout/page-header";
import { RouteTabs } from "@/components/layout/route-tabs";
import { Bar, Card, DownloadBar, PageSkeleton, TodayBar } from "@/components/shared/page-skeleton";
import { CALENDAR_TABS } from "@/features/calendar/params";

// Delivery Calendar: above calendar/layout.tsx, which awaits the deliveries before drawing its header, so this is the
// loading UI of all three views (Month's shape: the month card beside the two side cards). Moving between the views
// keeps the layout, so it shows only on the way in. Plain RouteTabs (the layout's CalendarTabs add the URL filters to
// the hrefs): the calendar's client controls stay out of this loading UI's bundle.
export default function Loading() {
  return (
    <PageSkeleton
      title="Delivery Calendar"
      actions={<><Bar width={130} height={38} /><DownloadBar /><TodayBar /></>}
      tabs={<RouteTabs tabs={CALENDAR_TABS} label="Calendar views" />}
    >
      <PageContainer>
        <div className="grid items-start gap-(--page-gap) lg:grid-cols-[minmax(0,1fr)_340px]">
          <Card height={791} />
          <div className="flex flex-col gap-(--page-gap)">
            <Card height={202} />
            <Card height={168} />
          </div>
        </div>
      </PageContainer>
    </PageSkeleton>
  );
}
