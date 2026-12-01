import { Suspense } from "react";

import { CalendarList } from "@/features/calendar/list-view";

/** List view: the layout's deliveries, filtered on the client by the URL, so this page loads nothing itself. */
export default function CalendarListPage() {
  return (
    <Suspense>
      <CalendarList />
    </Suspense>
  );
}
