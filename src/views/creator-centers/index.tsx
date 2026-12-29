import { CreatorCentersPanel } from "../../features/creator-center/CreatorCentersPanel";
import { PageHeader } from "../../components/PageHeader";

export function CreatorCentersPage() {
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader title="创作者中心" />
      <CreatorCentersPanel />
    </main>
  );
}
