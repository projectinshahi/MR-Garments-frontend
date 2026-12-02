import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PageError } from "@/components/shared/page-error";
import { DownloadBar, NeutralPageSkeleton, PageSkeleton, Table } from "@/components/shared/page-skeleton";

describe("PageSkeleton", () => {
  it("draws the real title at once and marks the body busy, revealed after a delay", () => {
    render(
      <PageSkeleton title="Orders" actions={<DownloadBar />}>
        <Table rows={10} row={58} pager />
      </PageSkeleton>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Orders" })).toBeInTheDocument();
    const body = screen.getByRole("status", { name: "Loading Orders" });
    expect(body).toHaveAttribute("aria-busy", "true");
    // The grey shapes fade in after 150 ms (opacity only), so a quick navigation shows no flash; the title does not wait.
    expect(body).toHaveClass("delay-150", "fade-in-0", "fill-mode-backwards");
    expect(screen.getByRole("heading", { level: 1 }).closest("[class*='delay-150']")).toBeNull();
    // One pulsing layer for the whole body (none per shape), still with reduced motion respected.
    const pulsing = document.querySelectorAll(".animate-pulse");
    expect(pulsing).toHaveLength(1);
    expect(pulsing[0]).toHaveClass("motion-reduce:animate-none");
    expect(body.querySelectorAll("[data-slot=skeleton]").length).toBeGreaterThan(10);
    expect([...body.querySelectorAll("[data-slot=skeleton]")].every((shape) => shape.classList.contains("animate-none"))).toBe(true);
  });

  it("draws a table at its row height: the header band, each row and the pager", () => {
    const { container } = render(<Table rows={10} row={58} head={39} pager />);
    const card = container.firstElementChild!;
    const bands = [...card.children] as HTMLElement[];
    expect(bands[0]!.style.height).toBe("39px");
    expect(bands.slice(1, 11).every((row) => row.style.height === "58px")).toBe(true);
    expect(bands[11]).toHaveClass("h-[59px]");
    expect(bands).toHaveLength(12);
  });

  it("the neutral page shape has no title text, only the busy region", () => {
    render(<NeutralPageSkeleton />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Loading…");
    expect(screen.getByRole("status", { name: "Loading page" })).toHaveAttribute("aria-busy", "true");
    // The title's grey bar is static too (it pulsed, and kept pulsing with reduced motion): one pulsing layer only.
    expect(document.querySelectorAll(".animate-pulse")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).querySelector("[data-slot=skeleton]")).toHaveClass("animate-none");
  });

  it("an error keeps the page header and offers Try again", async () => {
    const retry = vi.fn();
    render(<PageError title="Payments" retry={retry} />);
    expect(screen.getByRole("heading", { level: 1, name: "Payments" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("This page failed to load.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
