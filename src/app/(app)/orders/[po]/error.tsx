"use client";

import { PageContainer } from "@/components/layout/page-header";
import { ErrorState } from "@/components/shared/states";

// A tab that fails to load keeps the order's header and tab bar (the layout), with Try again in the tab's place.
export default function Error({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <PageContainer>
      <ErrorState description="This section failed to load." onRetry={retry} />
    </PageContainer>
  );
}
