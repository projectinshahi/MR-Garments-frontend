import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppSidebar, MobileNav, type ShellUser, SidebarFallback } from "@/components/layout/app-sidebar";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import { SampleDataNotice } from "@/components/layout/sample-data-notice";
import { NeutralPageSkeleton } from "@/components/shared/page-skeleton";
import { navFor, SESSION_ENDED_URL, userDetail } from "@/config/navigation";
import { getMe } from "@/lib/session";

/**
 * Sidebar plus content column. Pages render their own PageHeader (68 px bar) and PageContainer.
 * Batch 1: the sidebar is built from the signed-in user (ME-1) inside its own Suspense boundary, so the page content
 * never waits for it (Cache Components: session reads stay out of the layout's top level).
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh">
      <NavigationProgress />
      <Suspense fallback={<SidebarFallback />}>
        <ShellNavigation />
      </Suspense>
      <div className="flex min-h-svh flex-col md:pl-(--sidebar-width)">
        {/* Reads the pathname, which dynamic routes such as /orders/[po] only know at request time. */}
        <Suspense fallback={null}>
          <SampleDataNotice />
        </Suspense>
        {/* A full page load of a route with no loading UI of its own draws this neutral page shape. Being in the shared
            layout, it never shows on a client navigation. The main routes have a loading.tsx with their real header
            and body shape (components/shared/page-skeleton.tsx), revealed only after 150 ms: React keeps a shown
            fallback for at least 300 ms, which is why the old spinners flashed. */}
        <Suspense fallback={<NeutralPageSkeleton />}>{children}</Suspense>
      </div>
    </div>
  );
}

async function ShellNavigation() {
  const me = await getMe();
  if (!me) redirect(SESSION_ENDED_URL);
  const user: ShellUser = {
    name: me.name,
    initials: me.initials,
    detail: userDetail(me),
    sections: navFor(me),
    viewer: { shell: me.shell, permissions: me.permissions },
  };
  return (
    <>
      <AppSidebar user={user} />
      <MobileNav user={user} />
    </>
  );
}
