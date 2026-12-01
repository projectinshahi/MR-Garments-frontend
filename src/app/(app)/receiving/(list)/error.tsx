"use client";

import { PageError } from "@/components/shared/page-skeleton";

// The page failed to load: its header stays, with Try again (retry) under it.
export default function Error({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <PageError title="Receiving (China)" retry={retry} />;
}
