"use client";

import type { ColumnDef } from "@tanstack/react-table";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useMemo, useState } from "react";

import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { SectionCard } from "@/components/shared/cards";
import { DataTable } from "@/components/shared/data-table";
import { KeyValueList } from "@/components/shared/key-value-list";
import { DialogBodyLoading, preloadOn, usePreloadWhenIdle } from "@/components/shared/lazy-dialog";
import { PoLink } from "@/components/shared/po-link";
import { StatusPill, TermsBadge } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ContainerDetail } from "@/lib/api/types";
import { notifySuccess } from "@/lib/feedback";
import { formatDate, formatNumber, formatQty } from "@/lib/formatters";

import { ACTION_LABEL, CONTAINER_STATUS, containerActions, type ContainerAction } from "./containers-logic";
import type { ContainerDetailData } from "./data/queries";

// No reference design: built from the shell, cards, key-value list, DataTable and the Add supplier dialog pattern.
// Proposed wording throughout (no approved messages exist for container status changes).

const DESCRIPTION: Record<ContainerAction, string> = {
  sail: `Enter the date it sailed. The status changes to ${CONTAINER_STATUS.sea.label}.`,
  arrive: `The status changes to ${CONTAINER_STATUS.arrived.label}. After this, the container can't be changed.`,
  eta: "Correct the expected arrival in India.",
  dates: "Correct the sailing date or the expected arrival in India.",
};
const SAVED: Record<ContainerAction, string> = {
  sail: "Container marked as sailed",
  arrive: "Container marked as arrived",
  eta: "ETA saved",
  dates: "Dates saved",
};

const date = (value: string | null) => (value ? formatDate(value) : "–");
// The dialog's form (zod, react-hook-form) loads on demand: when the browser is idle, or on hover or focus of an action.
const loadForm = () => import("./container-dates-dialog");
const ContainerActionForm = dynamic(() => loadForm().then((m) => m.ContainerActionForm), { loading: DialogBodyLoading });

type Line = ContainerDetail["lines"][number];
const columnsFor = (linkPos: boolean): ColumnDef<Line>[] => [
  { id: "po", header: "PO", meta: { className: "w-[110px]" }, cell: ({ row }) => <PoLink po={row.original.po} linked={linkPos} /> },
  { accessorKey: "item", header: "Item" },
  { id: "bundles", header: "Bundles", meta: { align: "right", className: "w-[100px]" }, cell: ({ row }) => formatNumber(row.original.bundles) },
  {
    id: "quantity",
    header: "Quantity",
    meta: { align: "right", className: "w-[140px]" },
    cell: ({ row }) => formatQty(row.original.quantity, row.original.unit),
  },
];

/** Container detail (CON-4) with the status and date actions (CON-5) for users who can enter containers. */
export function ContainerDetailScreen({ data }: { data: ContainerDetailData }) {
  const { container, today, canEnter, linkPos } = data;
  const router = useRouter();
  const columns = useMemo(() => columnsFor(linkPos), [linkPos]);
  const actions = canEnter ? containerActions(container.status) : [];
  const status = CONTAINER_STATUS[container.status];
  const [dialog, setDialog] = useState<{ action: ContainerAction; open: boolean }>({ action: "sail", open: false });
  const close = () => setDialog((current) => ({ ...current, open: false }));
  // The page stays mounted when hidden (Activity): don't come back to a dialog left open.
  useLayoutEffect(() => () => setDialog((current) => ({ ...current, open: false })), []);
  usePreloadWhenIdle(loadForm, actions.length > 0);

  const actionButtons = actions.map((action, index) => (
    <Button key={action} size="header" variant={index === 0 ? "default" : "outline"} onClick={() => setDialog({ action, open: true })} {...preloadOn(loadForm)}>
      {ACTION_LABEL[action]}
    </Button>
  ));

  return (
    <>
      <PageHeader
        title={container.number}
        parent={{ label: "Containers", href: "/containers" }}
        titleAddon={<StatusPill tone={status.tone}>{status.label}</StatusPill>}
        // Below md the title would shrink to nothing beside two buttons, so the buttons move under the header.
        actions={actions.length ? <div className="hidden items-center gap-3.5 md:flex">{actionButtons}</div> : undefined}
      />
      <PageContainer>
        {actions.length ? <div className="flex flex-wrap items-center gap-3 md:hidden">{actionButtons}</div> : null}
        <div className="grid items-start gap-(--page-gap) lg:grid-cols-[minmax(0,1fr)_400px]">
          <SectionCard title="What is loaded" titleGap="none" bottomGap="tight" className="min-w-0">
            <DataTable
              columns={columns}
              data={container.lines}
              getRowId={(line) => line.orderLineId}
              variant="plain"
              density="snug"
              className="mt-3"
              emptyState="Nothing is loaded in this container."
            />
          </SectionCard>
          <SectionCard title="Container details" titleGap="none">
            <KeyValueList
              boldValues
              className="mt-[10px]"
              items={[
                { label: "Status", value: <StatusPill tone={status.tone}>{status.label}</StatusPill> },
                { label: "Shipping agent", value: container.agent.name },
                { label: "Terms", value: <TermsBadge terms={container.terms} /> },
                { label: "Port of loading", value: container.portOfLoading || "–" },
                { label: "Port of arrival", value: container.portOfArrival || "–" },
                { label: "Loaded on", value: date(container.loadedOn) },
                { label: "Sailed on", value: date(container.sailedOn) },
                { label: "ETA India", value: `${container.etaEstimated ? "Est. " : ""}${date(container.eta)}` },
                { label: "Bundles", value: formatNumber(container.bundles) },
              ]}
            />
            {container.status === "arrived" ? (
              <p className="mt-2 text-sm leading-5 text-muted-foreground">This container has arrived and can&apos;t be changed.</p>
            ) : null}
          </SectionCard>
        </div>
      </PageContainer>

      {canEnter ? (
        <Dialog open={dialog.open} onOpenChange={(open) => (open ? undefined : close())}>
          <DialogContent className="gap-0 pb-[26px]">
            <DialogHeader className="gap-[7px]">
              <DialogTitle className="text-[21px] leading-[26px]">{ACTION_LABEL[dialog.action]}</DialogTitle>
              <DialogDescription className="text-sm leading-5">{DESCRIPTION[dialog.action]}</DialogDescription>
            </DialogHeader>
            {/* DialogContent unmounts on close, so every opening starts from the saved dates. */}
            <ContainerActionForm
              key={dialog.action}
              action={dialog.action}
              container={container}
              today={today}
              onCancel={close}
              onStale={() => {
                // 409: another user already changed this container, so this page is out of date. Show the real state.
                close();
                router.refresh();
              }}
              onSaved={() => {
                notifySuccess(SAVED[dialog.action]);
                close();
                router.refresh();
              }}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
