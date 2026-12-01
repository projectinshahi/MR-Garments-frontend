import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { ErrorState } from "@/components/shared/states";

/**
 * A route's error state under its real header, with Try again (the route groups' error.tsx). Its own small module:
 * every error.tsx is client code, so it should not carry the loading shapes of page-skeleton.tsx.
 */
export function PageError({ title, parent, retry }: { title: React.ReactNode; parent?: { label: string; href: string }; retry: () => void }) {
  return (
    <>
      <PageHeader title={title} parent={parent} />
      <PageContainer>
        <ErrorState description="This page failed to load." onRetry={retry} />
      </PageContainer>
    </>
  );
}
