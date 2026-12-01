import { PageContainer } from "@/components/layout/page-header";
import { Bar, Card, DownloadBar, PageSkeleton } from "@/components/shared/page-skeleton";

// The Reports hub (reports-hub.tsx): the report cards (the first three are taller), Recently downloaded and the note.
export default function Loading() {
  return (
    <PageSkeleton title="Reports" actions={<><Bar width={139} height={37} /><Bar width={117} height={37} /><DownloadBar /></>}>
      <PageContainer>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 8 }, (_, index) => (
            <Card key={index} height={index < 3 ? 239.5 : 219.5} />
          ))}
        </div>
        <Card height={222} />
        <Bar height={40} className="w-full rounded-[10px]" />
      </PageContainer>
    </PageSkeleton>
  );
}
