import { EcosystemPanel } from "./components/EcosystemPanel";
import { PageHeader } from "../../components/PageHeader";

export function EcosystemPage() {
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="生态治理"
        description="审查平台准入矩阵、账号级能力降级、市场门禁与合约兼容性"
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="mx-auto max-w-[1320px]">
          <EcosystemPanel />
        </div>
      </div>
    </main>
  );
}
