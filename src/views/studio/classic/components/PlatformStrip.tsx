import { Plus, Send, Sparkles } from "../../../../components/Icons";
import { PlatformLogo } from "../../../../features/platform/PlatformLogo";
import { getPlatformVisual } from "../../../../utils/platformStyle";

import type { useClassicStudio } from "../hooks/useClassicStudio";

type Props = ReturnType<typeof useClassicStudio>["platformStrip"];

export function PlatformStrip({
  navigate,
  platformAccounts,
  publishTasks,
  createPublishTaskFromDraft,
  selected,
}: Props) {
  return (
    selected && (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
            <Send size={11} className="text-ink-muted" />
            分发到平台：
          </span>
          {platformAccounts.map((account) => {
            const visual = getPlatformVisual(account.platformName);
            const existingTask = publishTasks.find(
              (task) =>
                task.articleTitle === selected.title && task.platform === account.platformName,
            );
            return (
              <button
                key={account.id}
                type="button"
                onClick={() => {
                  if (existingTask) {
                    navigate("/publishing");
                  } else {
                    createPublishTaskFromDraft({
                      articleTitle: selected.title,
                      platform: account.platformName,
                      platformMark: visual.mark,
                      accountAlias: account.alias,
                    });
                  }
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-all ${
                  existingTask
                    ? "border-accent-border bg-accent-soft text-accent-deep hover:bg-accent-border"
                    : "border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink"
                }`}
                title={
                  existingTask
                    ? `已在 ${account.platformName} 发布队列中，点击前往查看`
                    : `为 ${account.platformName} 生成独立适配稿`
                }
              >
                <PlatformLogo platformName={account.platformName} size={14} />
                <span>{account.platformName}</span>
                {existingTask ? (
                  <span className="text-[10px] opacity-80">
                    {existingTask.status === "SUCCESS" ? "已发" : "队列中"}
                  </span>
                ) : (
                  <Plus size={10} className="text-ink-muted" />
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => navigate("/assistant")}
          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-accent hover:text-accent-deep"
        >
          <Sparkles size={11} />
          AI 润色标题
        </button>
      </div>
    )
  );
}
