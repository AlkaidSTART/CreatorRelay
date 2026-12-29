import { PageHeader } from "../../components/PageHeader";
import { PluginManager } from "./components/PluginManager";

export function AdaptersPage() {
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader title="适配器与插件" />
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-2 pb-7">
        <PluginManager />
      </div>
    </main>
  );
}
