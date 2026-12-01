import { Suspense } from "react";

import { CalendarWeek } from "@/features/calendar/week-view";

/** Week view: the layout's deliveries, filtered on the client by the URL, so this page loads nothing itself. */
export default function CalendarWeekPage() {
  return (
    <Suspense>
      <CalendarWeek />
    </Suspense>
  );
}
