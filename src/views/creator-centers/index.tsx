import { CreatorCentersPanel } from "../../features/creator-center/CreatorCentersPanel";
import { PageHeader } from "../../components/PageHeader";

export function CreatorCentersPage() {
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader title="创作者中心" description="管理各平台后台入口、隔离浏览器与日常浏览器回传" />
      <CreatorCentersPanel />
    </main>
  );
}
