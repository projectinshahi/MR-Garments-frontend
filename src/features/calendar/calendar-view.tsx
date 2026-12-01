"use client";

import { useSearchParams } from "next/navigation";
import { createContext, use } from "react";

import type { CalendarData } from "./data/queries";

// The calendar layout loads CAL-1 once and hands it to the views here. Each view filters it by the URL on the client,
// so a filter, tab or period change never waits for the server: the pages hold no data of their own, so the tab links
// prefetch them whole, and the filters and ‹ › only change the URL (controls.tsx).

const CalendarContext = createContext<CalendarData | null>(null);

/** The layout's deliveries, today and whether POs link, for every view below it. */
export function CalendarProvider({ data, children }: { data: CalendarData; children: React.ReactNode }) {
  return <CalendarContext value={data}>{children}</CalendarContext>;
}

/** The layout's data and the URL's parameters (useSearchParams: render inside <Suspense>). */
export function useCalendarView() {
  const data = use(CalendarContext);
  const params = useSearchParams();
  if (!data) throw new Error("A calendar view needs the calendar layout's CalendarProvider.");
  return { ...data, params };
}
