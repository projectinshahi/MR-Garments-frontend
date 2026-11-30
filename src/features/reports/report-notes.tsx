// The reports' small text pieces, in a module of their own: pages that use only these (supplier pages, order reports)
// would otherwise load report-screens.tsx and, through its charts, recharts.

/** Card subtitle under the title: 12.5 px muted (34, 36). */
export function CardSubtitle({ children }: { children: React.ReactNode }) {
  return <p className="text-[12.5px] leading-[21px] text-muted-foreground">{children}</p>;
}

/** Muted note under a card (34, 37). */
export function Footnote({ children }: { children: React.ReactNode }) {
  return <p className="text-[12.5px] leading-4 text-muted-foreground">{children}</p>;
}
