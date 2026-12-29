import { PageHeader } from "../../components/PageHeader";
import { PluginManager } from "./components/PluginManager";

export function AdaptersPage() {
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="适配器与插件"
        description="管理官方适配器安装、权限审查、能力探测与载荷校验"
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="mx-auto max-w-[1320px]">
          <PluginManager />
        </div>
      </div>
    </main>
  );
}
