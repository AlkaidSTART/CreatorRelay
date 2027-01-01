import { useUiStore } from "../stores/uiStore";
import { Button } from "./Button";
import { ArrowRight, Check, X } from "./Icons";

export interface SopGuideAction {
  label: string;
  onClick: () => void;
  variant?: "primary" | "secondary";
}

export interface SopGuideBarProps {
  currentStep: 1 | 2 | 3 | 4 | 5;
  completedSteps?: number[];
  hint: string;
  action?: SopGuideAction;
  className?: string;
}

export function SopGuideBar({
  currentStep,
  completedSteps = [],
  hint,
  action,
  className = "",
}: SopGuideBarProps) {
  const sopGuideSkipped = useUiStore((state) => state.sopGuideSkipped);
  const skipSopGuide = useUiStore((state) => state.skipSopGuide);
  const showToast = useUiStore((state) => state.showToast);

  if (sopGuideSkipped) return null;

  const handleSkip = () => {
    skipSopGuide();
    showToast("已永久跳过创作发布引导，可随时在「设置 → 常规与外观」恢复", 3000);
  };

  return (
    <section
      aria-label="创作发布流程引导"
      className={`rounded-md border border-border/75 bg-secondary-container/40 px-4 py-2.5 text-xs ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-ink">
          {completedSteps.includes(currentStep) && <Check size={13} className="text-ok" />}第{" "}
          {currentStep} 步
        </span>
        <p className="min-w-0 flex-1 leading-5 text-ink-secondary">
          {hint.replace(/^第 [1-5] 步：/, "")}
        </p>
        {action && (
          <Button
            variant={action.variant ?? "primary"}
            size="sm"
            onClick={action.onClick}
            className="shrink-0"
          >
            <span>{action.label}</span>
            <ArrowRight size={12} />
          </Button>
        )}
        <button
          type="button"
          onClick={handleSkip}
          aria-label="永久跳过创作发布引导"
          title="永久隐藏此引导条（可在 设置 → 常规与外观 恢复）"
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium text-ink-muted transition-colors hover:bg-hover/70 hover:text-ink"
        >
          <span>跳过</span>
          <X size={12} />
        </button>
      </div>
    </section>
  );
}
