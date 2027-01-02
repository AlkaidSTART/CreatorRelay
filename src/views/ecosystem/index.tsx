import { Engagement } from "./components/Engagement";
import { EcosystemPanel } from "./components/EcosystemPanel";
import { PageHeader } from "@/components/PageHeader";

export function EcosystemPage() {
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader title="生态治理" description="管理已接入账号的互动任务与平台能力" />
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="mx-auto max-w-[1320px]">
          <Engagement />
          <details>
            <summary className="cursor-pointer py-4 font-medium">平台准入与兼容性审查</summary>
            <EcosystemPanel />
          </details>
        </div>
      </div>
    </main>
  );
}
