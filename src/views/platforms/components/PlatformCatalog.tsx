import { Button } from "../../../components/Button";
import { PlatformLogo } from "../../../features/platform/PlatformLogo";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["platformCatalog"];

export function PlatformCatalog({ setAddPlatformId, setAddAlias, visibleCatalog }: Props) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-2">
        <h2 className="text-md font-medium text-ink">支持平台目录</h2>
        <span className="text-xs text-ink-muted">{visibleCatalog.length}</span>
      </div>

      <div className="divide-y divide-line border-y border-line">
        {visibleCatalog.map((platform) => {
          const availableMethods = platform.authMethods.filter((method) => method.available);
          return (
            <div
              key={platform.id}
              className="flex flex-wrap items-center gap-4 px-3 py-3 transition-colors hover:bg-hover/40"
            >
              <div className="flex min-w-[200px] flex-1 items-center gap-3">
                <PlatformLogo platformId={platform.id} platformName={platform.name} size={20} />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink">{platform.name}</div>
                  <div className="text-xs text-ink-muted">
                    {platform.categoryLabel} · {platform.contentFormats}
                  </div>
                </div>
              </div>
              <div className="min-w-[220px] flex-1 text-xs text-ink-secondary">
                {availableMethods.length > 0
                  ? availableMethods.map((method) => method.label).join("、")
                  : "暂无可用自动认证方式"}
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setAddPlatformId(platform.id);
                  setAddAlias("");
                }}
              >
                添加
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
