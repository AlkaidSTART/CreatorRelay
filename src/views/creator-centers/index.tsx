import { CreatorCentersPanel } from "@/features/creator-center/CreatorCentersPanel";
import { PageHeader } from "@/components/PageHeader";

export function CreatorCentersPage() {
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="创作者中心"
        description="在内置 Moltskin 浏览器中登录、查看和操作各平台后台"
      />
      <CreatorCentersPanel />
    </main>
  );
}
