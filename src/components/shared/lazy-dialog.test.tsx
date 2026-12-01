import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { lazy, Suspense } from "react";
import { describe, expect, it } from "vitest";

import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

import { DialogBodyLoading } from "./lazy-dialog";

type Module = { default: React.ComponentType };

/** A dialog whose body loads when the test says so (next/dynamic is React.lazy plus this loading body). */
function setup(focusSelf = false) {
  let finish!: (module: Module) => void;
  const Body = lazy(() => new Promise<Module>((resolve) => (finish = resolve)));
  render(
    <Dialog>
      <DialogTrigger>Open</DialogTrigger>
      <DialogContent
        onOpenAutoFocus={
          focusSelf
            ? (event) => {
                event.preventDefault();
                (event.currentTarget as HTMLElement).focus();
              }
            : undefined
        }
      >
        <DialogTitle>Record payment</DialogTitle>
        <Suspense fallback={<DialogBodyLoading />}>
          <Body />
        </Suspense>
      </DialogContent>
    </Dialog>,
  );
  const load = () => act(async () => finish({ default: () => <input aria-label="Amount" /> }));
  return { load, user: userEvent.setup() };
}

describe("DialogBodyLoading", () => {
  it("moves focus from the Close button to the body's first field once the body loads", async () => {
    const { load, user } = setup();
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await load();
    expect(screen.getByLabelText("Amount")).toHaveFocus();
  });

  it("leaves a dialog that focuses itself as it is", async () => {
    const { load, user } = setup(true);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await load();
    expect(screen.getByRole("dialog")).toHaveFocus();
  });
});
