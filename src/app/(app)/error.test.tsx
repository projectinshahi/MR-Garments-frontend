import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AppError from "./error";

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

describe("(app) error boundary", () => {
  beforeEach(() => {
    nav.pathname = "/";
  });

  it.each([
    ["/", "Dashboard"],
    ["/receiving", "Received (China)"],
    ["/supplier-ledger/abc", "Supplier ledger"],
    ["/deposits/advance", "Supplier ledger"],
    ["/reports/orders", "Reports"],
  ])("%s: the section's header with Try again", async (pathname, title) => {
    nav.pathname = pathname;
    const retry = vi.fn();
    render(<AppError error={new Error("boom")} retry={retry} />);
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("This page failed to load.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("a page outside the sidebar: the message and Try again, no header", () => {
    nav.pathname = "/profile";
    render(<AppError error={new Error("boom")} retry={vi.fn()} />);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByText("This page failed to load.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
