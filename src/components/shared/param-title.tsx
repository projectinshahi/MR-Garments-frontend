"use client";

import { useParams } from "next/navigation";

import { decodePath } from "@/lib/utils";

/**
 * A loading header's title from the URL (the PO of /orders/[po]): on a client navigation the router knows it at once.
 * The static shell has no params yet, so it suspends there: wrap it in a Suspense with a TitleSkeleton.
 */
export function ParamTitle({ name }: { name: string }) {
  const value = useParams()[name];
  return typeof value === "string" ? decodePath(value) : null;
}
