import { EcosystemPanel } from "./components/EcosystemPanel";
import { PageHeader } from "../../components/PageHeader";

export function EcosystemPage() {
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader title="生态治理" />
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-2 pb-7">
        <EcosystemPanel />
      </div>
    </main>
  );
}
