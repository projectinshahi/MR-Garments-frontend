import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

import { DialogBodyLoading, lazyComponent } from "./lazy-dialog";

type Module = { default: React.ComponentType };

/** A dialog whose body loads when the test says so, behind DialogBodyLoading (as lazyComponent's default fallback). */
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

describe("lazyComponent", () => {
  const Hello = ({ name }: { name: string }) => <p>Hello {name}</p>;

  it("renders at once, with no fallback, once its code has loaded", async () => {
    const [Lazy, load] = lazyComponent(async () => Hello, <p>Loading</p>);
    await load();
    render(<Lazy name="Anita" />);
    expect(screen.getByText("Hello Anita")).toBeVisible();
    expect(screen.queryByText("Loading")).not.toBeInTheDocument();
  });

  it("shows the fallback until the code arrives, and loads it once", async () => {
    let finish!: (component: typeof Hello) => void;
    const importer = vi.fn(() => new Promise<typeof Hello>((resolve) => (finish = resolve)));
    const [Lazy, load] = lazyComponent(importer, <p>Loading</p>);
    void load();
    // A plain root, as in the browser: inside a synchronous act() React doesn't retry a component that used a promise.
    const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    root.render(<Lazy name="Suresh" />);
    await waitFor(() => expect(container).toHaveTextContent("Loading"));
    finish(Hello);
    // React keeps a fallback it has shown for at least 300 ms.
    await waitFor(() => expect(container).toHaveTextContent("Hello Suresh"));
    expect(importer).toHaveBeenCalledOnce();
    root.unmount();
    container.remove();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  });
});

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
