"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { RouteTabs, type RouteTab } from "@/components/layout/route-tabs";
import { FilterSelect, type FilterOption } from "@/components/shared/filters";

import { filterQuery, hrefWith, optionParam } from "./params";

type ParamSelectProps = { param: string; label: string; options: FilterOption[]; size?: "default" | "sm"; className?: string };

/**
 * The calendar's URL changes (filters, ‹ › and Today) with no server round trip: the views hold every delivery and
 * filter them from the URL on the client. history.pushState adds the history entry (Back undoes the change) and Next
 * keeps useSearchParams in sync with it, so every part of the page redraws at once.
 */
const pushUrl = (href: string) => window.history.pushState(null, "", href);

/**
 * A link to the same calendar view with other URL parameters (‹ › Today). A plain click only changes the URL
 * (`pushUrl`); a middle, Ctrl or Cmd click still opens the view in a new tab, where the full load reads the URL.
 */
export function ParamLink({ href, ...props }: Omit<React.ComponentProps<typeof Link>, "href" | "onClick" | "prefetch" | "scroll"> & { href: string }) {
  return (
    <Link
      {...props}
      href={href}
      // A plain click never navigates, so there is nothing to prefetch.
      prefetch={false}
      scroll={false}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        pushUrl(href);
      }}
    />
  );
}

/** A filter dropdown kept in the URL (`?<param>=`, "all" removes it). The other parameters stay; see `pushUrl`. */
export function ParamSelect({ param, ...select }: ParamSelectProps) {
  return (
    <Suspense fallback={<FilterSelect {...select} value="all" onValueChange={() => {}} />}>
      <BoundSelect param={param} {...select} />
    </Suspense>
  );
}

function BoundSelect({ param, options, ...select }: ParamSelectProps) {
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <FilterSelect
      {...select}
      options={options}
      value={optionParam(params, param, options)}
      onValueChange={(value) => pushUrl(hrefWith(pathname, params, param, value === "all" ? null : value))}
    />
  );
}

/** The Month, Week and List tabs, carrying the supplier and date-range filters to the other views. */
export function CalendarTabs({ tabs }: { tabs: RouteTab[] }) {
  return (
    <Suspense fallback={<RouteTabs tabs={tabs} label="Calendar views" />}>
      <FilteredTabs tabs={tabs} />
    </Suspense>
  );
}

function FilteredTabs({ tabs }: { tabs: RouteTab[] }) {
  const query = filterQuery(useSearchParams());
  return <RouteTabs label="Calendar views" tabs={query ? tabs.map((tab) => ({ ...tab, href: `${tab.href}?${query}` })) : tabs} />;
}
