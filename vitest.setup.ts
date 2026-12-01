import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeAll, vi } from "vitest";

afterEach(cleanup);

// jsdom has no layout, so no scrollIntoView (the currency picker keeps its active row in view with it).
if (typeof Element !== "undefined") Element.prototype.scrollIntoView ??= () => {};

// next/dynamic: dialog bodies and the chart load on demand in the app. Tests render them at once, as before: every
// dynamic() module a test file imports is loaded before its tests run. The browser tests cover the loading itself.
const dynamicModules = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/dynamic", async () => {
  const { createElement } = await import("react");
  type Loaded = React.ComponentType<object> | { default: React.ComponentType<object> };
  return {
    default: (load: () => Promise<Loaded>) => {
      let Component: React.ComponentType<object> | null = null;
      dynamicModules.push(async () => {
        const loaded = await load();
        Component = "default" in loaded ? loaded.default : loaded;
      });
      return function Dynamic(props: object) {
        return Component ? createElement(Component, props) : null;
      };
    },
  };
});
beforeAll(() => Promise.all(dynamicModules.map((load) => load())));
