import { PageContainer } from "@/components/layout/page-header";
import { Card, DownloadBar, Kpis, PageSkeleton, SearchBar, TodayBar } from "@/components/shared/page-skeleton";

// The dashboard's shape: five 104 px KPI cards over the 2 x 2 card grid that fills the window (dashboard-screen.tsx).
export default function Loading() {
  return (
    <PageSkeleton title="Dashboard" actions={<><SearchBar /><DownloadBar /><TodayBar /></>}>
      <PageContainer className="pb-[28px]">
        <Kpis count={5} height={104} />
        <div className="grid grid-cols-1 gap-(--page-gap) lg:flex-1 lg:grid-cols-2 lg:grid-rows-[1fr_1fr]">
          {[0, 1, 2, 3].map((index) => (
            <Card key={index} className="h-[321px] lg:h-auto" />
          ))}
        </div>
      </PageContainer>
    </PageSkeleton>
  );
}
