import { useNavigate } from "react-router";
import { SOP_ROUTES } from "../routes/navigation";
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
  const navigate = useNavigate();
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
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
          {SOP_ROUTES.map((route, index) => {
            const stepNum = route.step ?? index + 1;
            const isActive = stepNum === currentStep;
            const isDone = completedSteps.includes(stepNum) && !isActive;
            return (
              <div key={route.id} className="flex items-center gap-1.5">
                {index > 0 && (
                  <ArrowRight size={11} className="shrink-0 text-ink-faint" aria-hidden="true" />
                )}
                <button
                  type="button"
                  onClick={() => navigate(route.path)}
                  aria-current={isActive ? "step" : undefined}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] transition-colors ${
                    isActive
                      ? "bg-accent/15 font-semibold text-accent-deep"
                      : isDone
                        ? "font-medium text-ok hover:bg-hover/60"
                        : "text-ink-muted hover:bg-hover/60 hover:text-ink"
                  }`}
                >
                  <span
                    className={`grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] font-semibold tabular-nums ${
                      isActive
                        ? "bg-accent text-accent-on"
                        : isDone
                          ? "bg-ok/15 text-ok"
                          : "bg-surface-high text-ink-muted"
                    }`}
                  >
                    {isDone ? <Check size={10} strokeWidth={2.5} /> : stepNum}
                  </span>
                  <span className="whitespace-nowrap">{route.label}</span>
                </button>
              </div>
            );
          })}
        </div>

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

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2">
        <p className="min-w-0 flex-1 leading-5 text-ink-secondary">{hint}</p>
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
      </div>
    </section>
  );
}
