import { AiProviderSettings } from "./components/AiProviderSettings";
import { PageHeader } from "../../../components/PageHeader";

export function AiSettingsPage() {
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader title="AI 模型配置" />
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-2 pb-7">
        <div className="max-w-4xl">
          <AiProviderSettings />
        </div>
      </div>
    </main>
  );
}
