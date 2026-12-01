"use client";

import { useEffect, useRef } from "react";

import { Spinner } from "@/components/ui/spinner";

// Dialog bodies loaded on demand (next/dynamic): their forms bring zod and react-hook-form, which the page itself
// doesn't need. The trigger and the dialog frame stay in the page. The body's code loads once the browser is idle
// after the page settles, or sooner when the trigger is hovered, touched or focused, so opening rarely waits for it.
// Use: `const loadForm = () => import("./x-form")`, `dynamic(() => loadForm().then((m) => m.XForm), { loading: DialogBodyLoading })`.

/** Trigger props: hover, touch or keyboard focus starts loading the body. */
export const preloadOn = (load: () => unknown) => ({ onPointerEnter: () => void load(), onFocus: () => void load() });

/**
 * Starts loading the body once the browser is idle (Safari has no requestIdleCallback: shortly after the page shows).
 * `enabled`: false when the user can't open the dialog, so its code is never fetched.
 */
export function usePreloadWhenIdle(load: () => unknown, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    if (typeof requestIdleCallback !== "function") {
      const timer = setTimeout(() => void load(), 500);
      return () => clearTimeout(timer);
    }
    const id = requestIdleCallback(() => void load(), { timeout: 3000 });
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
