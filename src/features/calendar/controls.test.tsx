import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CalendarTabs, ParamLink, ParamSelect } from "./controls";

const mocks = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/calendar",
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
// The calendar's URL changes go through history.pushState only (Next keeps useSearchParams in sync): no server render.
const pushState = vi.spyOn(window.history, "pushState");
const pushed = () => pushState.mock.calls.map((call) => call[2]);

const suppliers = [
  { value: "all", label: "All suppliers" },
  { value: "Foshan Fabrics", label: "Foshan Fabrics" },
  { value: "Yiwu Trims Ltd.", label: "Yiwu Trims Ltd." },
];

beforeEach(() => {
  pushState.mockClear();
  window.history.replaceState(null, "", "/calendar");
});

describe("ParamSelect", () => {
  it("shows the supplier in the URL and switches it, keeping the month", async () => {
    mocks.search = "month=2026-12&supplier=Foshan+Fabrics";
    render(<ParamSelect param="supplier" label="Supplier" options={suppliers} />);
    await userEvent.click(screen.getByRole("button", { name: "Supplier: Foshan Fabrics" }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Yiwu Trims Ltd." }));
    expect(pushed()).toEqual(["/calendar?month=2026-12&supplier=Yiwu+Trims+Ltd."]);
  });

  it("shows All for an unknown supplier and removes the parameter when All is picked", async () => {
    mocks.search = "supplier=Gone+Co.";
    render(<ParamSelect param="supplier" label="Supplier" options={suppliers} />);
    await userEvent.click(screen.getByRole("button", { name: "Supplier: All suppliers" }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: "All suppliers" }));
    expect(pushed()).toEqual(["/calendar"]);
  });
});

describe("ParamLink", () => {
  it("a plain click only pushes its URL; a Ctrl or middle click is left to the browser (a new tab)", () => {
    render(<ParamLink href="/calendar?month=2027-01">Next</ParamLink>);
    const link = screen.getByRole("link", { name: "Next" });
    expect(link).toHaveAttribute("href", "/calendar?month=2027-01");
    expect(fireEvent.click(link)).toBe(false);
    expect(pushed()).toEqual(["/calendar?month=2027-01"]);
    expect(window.location.search).toBe("?month=2027-01");
    pushState.mockClear();
    // jsdom can't open a tab: stop its default navigation (capture phase, after which the link's handler still runs).
    const stop = (event: Event) => event.preventDefault();
    document.addEventListener("click", stop, true);
    fireEvent.click(link, { ctrlKey: true });
    fireEvent.click(link, { button: 1 });
    document.removeEventListener("click", stop, true);
    expect(pushState).not.toHaveBeenCalled();
  });
});

describe("CalendarTabs", () => {
  const tabs = [
    { href: "/calendar", label: "Month", chip: "a" },
    { href: "/calendar/list", label: "List", chip: "c" },
  ];

  it("carries the supplier and range filters to every tab, but not the month", () => {
    mocks.search = "month=2026-12&supplier=Foshan+Fabrics&range=next-7";
    render(<CalendarTabs tabs={tabs} />);
    expect(screen.getByRole("link", { name: /List/ })).toHaveAttribute("href", "/calendar/list?supplier=Foshan+Fabrics&range=next-7");
    expect(screen.getByRole("link", { name: /Month/ })).toHaveAttribute("href", "/calendar?supplier=Foshan+Fabrics&range=next-7");
  });

  it("links to the plain views without filters", () => {
    mocks.search = "month=2026-12";
    render(<CalendarTabs tabs={tabs} />);
    expect(screen.getByRole("link", { name: /List/ })).toHaveAttribute("href", "/calendar/list");
    expect(screen.getByRole("link", { name: /Month/ })).toHaveAttribute("aria-current", "page");
  });
});
