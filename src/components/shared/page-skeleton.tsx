import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { KpiRow } from "@/components/shared/cards";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Route loading UIs (performance pass 3). A route's loading.tsx draws its real header (title, breadcrumb, tabs) at once
// and the shape of its body in grey, at the real sizes, so nothing moves when the page arrives.
// React keeps a shown fallback for at least 300 ms (the reason AppShell once dropped route loading UIs), so the grey
// only fades in after 150 ms: a quick navigation shows the new header over a calm, nearly empty body, a slow one (a
// phone, far from the server) the page's shape.
// Only the slow routes have one (final adjustments, 2026-12-01): those whose server time on the production-size copy,
// production latency model, is 550 ms or more (dashboard, orders lists, order page, payments, a supplier's history and
// ledger, reports hub, order reports, receiving, warehouse, landed cost). Faster routes keep the page on screen with the
// navigation progress bar until the next one is ready (docs/perf-site/PHASE-2-REPORT.md).
// The grey shapes are static; the busy body pulses as one layer (one composited animation, not one per shape).
const REVEAL = "animate-in fade-in-0 fill-mode-backwards delay-150 duration-300 ease-in";

type PageSkeletonProps = {
  /** The page's real title; a ParamTitle or TitleSkeleton when it comes from the data. */
  title: React.ReactNode;
  parent?: { label: string; href: string };
  /** Footprints of the header's controls (Bar, DownloadBar…), revealed with the body. */
  actions?: React.ReactNode;
  /** The real tab bar (RouteTabs) when the page has one under its header. */
  tabs?: React.ReactNode;
  /** What a screen reader hears: "Loading Orders". */
  label?: string;
  /** The body: usually a PageContainer of Kpis, Card and Table shapes. */
  children: React.ReactNode;
};

/** A route's loading UI: its header and tab bar, and its body's shape (marked busy). */
export function PageSkeleton({ title, parent, actions, tabs, label, children }: PageSkeletonProps) {
  return (
    <>
      <PageHeader title={title} parent={parent} actions={actions ? <span className={cn("flex items-center gap-3.5", REVEAL)}>{actions}</span> : undefined} />
      {tabs}
      <SkeletonBody label={label ?? (typeof title === "string" ? `Loading ${title}` : "Loading page")}>{children}</SkeletonBody>
    </>
  );
}

/** The busy region of a loading UI, revealed after 150 ms: a whole page's body, or one tab's (the order tabs). */
export function SkeletonBody({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={cn("flex flex-1 flex-col", REVEAL)}>
      <div className="flex flex-1 flex-col animate-pulse motion-reduce:animate-none">{children}</div>
    </div>
  );
}

/** A tab bar whose tabs depend on the data (the order's sections): bars of these widths in the 46 px band. */
export function TabsSkeleton({ widths }: { widths: number[] }) {
  return (
    <div className="flex h-(--tabs-height) shrink-0 items-center gap-1 overflow-hidden border-b bg-card px-4 md:px-(--page-padding)">
      {widths.map((width, index) => (
        <span key={index} className={cn("flex shrink-0 justify-center", REVEAL)} style={{ width }}>
          <Bar width={width - 28} height={16} className="rounded-md" />
        </span>
      ))}
    </div>
  );
}

/** The neutral page shape: a full page load before the route's own loading UI or data is known. */
export function NeutralPageSkeleton() {
  return (
    <PageSkeleton title={<TitleSkeleton />}>
      <PageContainer>
        <Table rows={10} />
      </PageContainer>
    </PageSkeleton>
  );
}

/** A grey block of a measured size (px): a header control, a filter, a chart. */
export function Bar({ width, height = 40, className }: { width?: number; height?: number; className?: string }) {
  return <Skeleton className={cn("shrink-0 rounded-lg animate-none", className)} style={{ width, height }} />;
}

/** The header's Download report button: an icon on a phone. */
export function DownloadBar() {
  return <Bar height={34} className="w-[38px] sm:w-[183px]" />;
}

/** The header search box, hidden on a phone. */
export function SearchBar() {
  return <Bar width={250} height={38} className="hidden sm:block" />;
}

/** The header's "Today, 1 Dec 2026" pill; `phone`: it stays on a phone (Suppliers). */
export function TodayBar({ phone = false }: { phone?: boolean }) {
  return <Bar width={143} height={31} className={phone ? undefined : "max-sm:hidden"} />;
}

/** A title that comes from the data (a supplier's name): a bar, with the words for screen readers. */
export function TitleSkeleton() {
  return (
    <>
      <span className="sr-only">Loading…</span>
      {/* Static like the other shapes (only the busy body pulses); the wrapper fades it in with them. */}
      <span aria-hidden className={cn("inline-block align-middle", REVEAL)}>
        <Skeleton className="block h-5 w-48 animate-none" />
      </span>
    </>
  );
}

/** A row of KPI cards of the real height (91.5 px default cards, 104 px dashboard cards, 109.5 px with a long value). */
export function Kpis({ count, height = 91.5, gap = "sm", className }: { count: number; height?: number; gap?: "default" | "sm"; className?: string }) {
  return (
    <KpiRow gap={gap} className={className}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex flex-col gap-2.5 rounded-xl border bg-card px-[18px] pt-[18px]" style={{ height }}>
          <Bar width={110} height={12} />
          <Bar width={90} height={24} />
          <Bar width={130} height={12} />
        </div>
      ))}
    </KpiRow>
  );
}

/** A row of filter controls (40 px high) of these widths. */
export function Filters({ widths, className }: { widths: number[]; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      {widths.map((width, index) => (
        <Bar key={index} width={width} />
      ))}
    </div>
  );
}

/** A bordered card: a title line, then `children`, or a fixed `height`. */
export function Card({ height, title = true, className, children }: { height?: number; title?: boolean; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("min-w-0 rounded-xl border bg-card px-5 pt-4 pb-5", className)} style={{ height }}>
      {title ? <Bar width={160} height={22} className="rounded-md" /> : null}
      {children}
    </div>
  );
}

// Column widths of the grey cells, repeated across a row.
const CELLS = ["w-[9%]", "w-[18%]", "w-[16%]", "w-[10%]", "w-[12%]", "w-[14%]"];

/**
 * A table card at its DataTable sizes: the tinted header band (`head` px: 39 tall, 44 default, 34 sm), `rows` rows of
 * `row` px (53 default, 58 tall, 61 relaxed, 65 loose), the 49 px totals row (`foot`) and the pager's 59 px band.
 */
export function Table({ rows, row = 53, head = 39, foot = false, pager = false, className }: { rows: number; row?: number; head?: number; foot?: boolean; pager?: boolean; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl border bg-card", className)}>
      <div className="border-b bg-table-head" style={{ height: head }} />
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-[4%] border-b border-border-subtle px-5" style={{ height: row }}>
          {CELLS.map((width, cell) => (
            <Skeleton key={cell} className={cn("h-3.5 animate-none", width, cell > 2 && "max-sm:hidden")} />
          ))}
        </div>
      ))}
      {foot ? <div className="h-[49px] border-t-2 border-navy bg-table-head" /> : null}
      {pager ? (
        <div className="flex h-[59px] items-center justify-between border-t px-5">
          <Bar width={170} height={14} />
          <Bar width={150} height={30} />
        </div>
      ) : null}
    </div>
  );
}
