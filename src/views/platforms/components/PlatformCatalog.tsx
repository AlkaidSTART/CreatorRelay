import { Button } from "../../../components/Button";
import { PlatformLogo } from "../../../features/platform/PlatformLogo";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["platformCatalog"];

export function PlatformCatalog({ setAddPlatformId, setAddAlias, visibleCatalog }: Props) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-2.5">
        <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">支持平台目录</h2>
        <span className="text-xs font-medium tabular-nums text-ink-muted">
          {visibleCatalog.length}
        </span>
      </div>

      <div className="grid gap-x-8 border-t border-line lg:grid-cols-2">
        {visibleCatalog.map((platform) => {
          const availableMethods = platform.authMethods.filter((method) => method.available);
          return (
            <div
              key={platform.id}
              className="flex items-center justify-between gap-4 border-b border-line px-1 py-4 transition-colors hover:bg-hover/35"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <PlatformLogo platformId={platform.id} platformName={platform.name} size={22} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-ink">{platform.name}</div>
                  <div className="mt-0.5 truncate text-xs text-ink-muted">
                    {platform.categoryLabel} · {platform.contentFormats}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-ink-faint">
                    {availableMethods.length > 0
                      ? availableMethods.map((method) => method.label).join("、")
                      : "暂无可用自动认证方式"}
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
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
