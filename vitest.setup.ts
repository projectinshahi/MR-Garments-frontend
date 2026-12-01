import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeAll, vi } from "vitest";

afterEach(cleanup);

// jsdom has no layout, so no scrollIntoView (the currency picker keeps its active row in view with it).
if (typeof Element !== "undefined") Element.prototype.scrollIntoView ??= () => {};

// Dialog bodies (lazyComponent) and the chart (next/dynamic) load on demand in the app. Tests render them at once, as
// before: every such module a test file imports is loaded before its tests run. The browser tests cover the loading.
const onDemand = vi.hoisted(() => [] as (() => Promise<unknown>)[]);
vi.mock("next/dynamic", async () => {
  const { createElement } = await import("react");
  type Loaded = React.ComponentType<object> | { default: React.ComponentType<object> };
  return {
    default: (load: () => Promise<Loaded>) => {
      let Component: React.ComponentType<object> | null = null;
      onDemand.push(async () => {
        const loaded = await load();
        Component = "default" in loaded ? loaded.default : loaded;
      });
      return function Dynamic(props: object) {
        return Component ? createElement(Component, props) : null;
      };
    },
  };
});
vi.mock("@/components/shared/lazy-dialog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/shared/lazy-dialog")>();
  const lazyComponent: typeof actual.lazyComponent = (...args) => {
    const made = actual.lazyComponent(...args);
    onDemand.push(made[1]);
    return made;
  };
  return { ...actual, lazyComponent };
});
beforeAll(() => Promise.all(onDemand.map((load) => load())));
