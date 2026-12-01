"use client";

import { Suspense, use, useEffect, useRef } from "react";

import { Spinner } from "@/components/ui/spinner";

// Dialog bodies loaded on demand: their forms bring zod and react-hook-form, which the page itself doesn't need. The
// trigger and the dialog frame stay in the page. The body's code loads once the browser is idle after the page
// settles, or sooner when the trigger is hovered, touched or focused, so opening rarely waits for it.
// Use: `const [XForm, loadXForm] = lazyComponent(() => import("./x-form").then((m) => m.XForm))`.

/**
 * A component whose code loads on demand, and `load`, which starts loading it (once; again after a failure). Once
 * loaded it renders at once; until then `fallback` shows (a spinner in the dialog body by default). Not next/dynamic:
 * React.lazy suspends on its first render even when the code is already here, and React keeps a fallback it has shown
 * for at least 300 ms, so every first opening of a dialog took 300 ms. Here only a component whose code is still
 * missing suspends (React's `use` on the loading promise).
 */
export function lazyComponent<P extends object>(importer: () => Promise<React.ComponentType<P>>, fallback: React.ReactNode = <DialogBodyLoading />) {
  let Loaded: React.ComponentType<P> | null = null;
  let loading: Promise<void> | null = null;
  const load = () =>
    (loading ??= importer().then(
      (component) => {
        Loaded = component;
      },
      (error: unknown) => {
        loading = null;
        throw error;
      },
    ));
  function Code(props: P) {
    if (!Loaded) use(load());
    return Loaded ? <Loaded {...props} /> : null;
  }
  function LazyComponent(props: P) {
    return (
      <Suspense fallback={fallback}>
        <Code {...props} />
      </Suspense>
    );
  }
  return [LazyComponent, load] as const;
}

// A failed preload is not an error: opening the dialog loads it again, and shows the failure then.
const quietly = (load: () => Promise<unknown>) => () => void load().catch(() => {});

/** Trigger props: hover, touch or keyboard focus starts loading the body. */
export const preloadOn = (load: () => Promise<unknown>) => ({ onPointerEnter: quietly(load), onFocus: quietly(load) });

/**
 * Starts loading the body once the browser is idle (Safari has no requestIdleCallback: shortly after the page shows).
 * `enabled`: false when the user can't open the dialog, so its code is never fetched.
 */
export function usePreloadWhenIdle(load: () => Promise<unknown>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    if (typeof requestIdleCallback !== "function") {
      const timer = setTimeout(quietly(load), 500);
      return () => clearTimeout(timer);
    }
    const id = requestIdleCallback(quietly(load), { timeout: 3000 });
    return () => cancelIdleCallback(id);
  }, [load, enabled]);
}

const FOCUSABLE = "input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])";

/**
 * In the dialog while its body loads. Radix focuses the first field when a dialog opens; with only this placeholder
 * inside, that is the Close button. So when the body replaces it, focus moves on to the body's first field, as when
 * the body was already loaded. Dialogs that focus themselves (Settings, Edit order) keep their focus.
 */
export function DialogBodyLoading() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const body = ref.current?.closest<HTMLElement>("[data-slot=dialog-body]");
    const close = body?.parentElement?.querySelector("[data-slot=dialog-close]");
    return () => {
      if (body?.isConnected && close && document.activeElement === close) body.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    };
  }, []);
  return (
    <div ref={ref} className="flex min-h-40 items-center justify-center">
      <Spinner className="size-5 text-muted-foreground" />
    </div>
  );
}
