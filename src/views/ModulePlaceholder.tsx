import { useNavigate } from "react-router";
import { findRouteByPathname } from "../routes/navigation";
import { Button } from "../components/Button";
import { PageHeader } from "../components/PageHeader";

export function ModulePlaceholder({ routeId }: { routeId: string }) {
  const navigate = useNavigate();
  const route = findRouteByPathname(`/${routeId}`);

  return (
    <main className="flex h-full min-w-0 flex-col bg-canvas">
      <PageHeader title={route.label} />
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-8">
        <div className="max-w-2xl space-y-4">
          <p className="text-sm text-ink-secondary">
            {route.label}尚未开放（{route.milestone} · 规划中）。
          </p>
          <div className="flex items-center gap-2">
            <Button variant="primary" size="md" onClick={() => navigate("/settings")}>
              查看系统与诊断
            </Button>
            <Button variant="secondary" size="md" onClick={() => navigate("/studio")}>
              返回内容工作室
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
