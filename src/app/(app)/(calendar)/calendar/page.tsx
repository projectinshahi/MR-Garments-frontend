import { Suspense } from "react";

import { CalendarMonth } from "@/features/calendar/month-view";

/** Month view: the layout's deliveries, filtered on the client by the URL, so this page loads nothing itself. */
export default function CalendarMonthPage() {
  return (
    <Suspense>
      <CalendarMonth />
    </Suspense>
  );
}
