import { motion, useReducedMotion } from "motion/react";
import { SNAPPY_SPRING } from "../../../lib/motion";
import { categoryFilterOptions } from "../model";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["categoryFilters"];

export function CategoryFilters({ accounts, categoryFilter, setCategoryFilter }: Props) {
  const reducedMotion = useReducedMotion();
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="平台类型筛选">
      {categoryFilterOptions.map((option) => {
        const count =
          option.id === "ALL"
            ? accounts.length
            : accounts.filter((account) => account.category === option.id).length;
        const selected = categoryFilter === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => setCategoryFilter(option.id)}
            className={`relative inline-flex h-8.5 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
              selected
                ? "text-on-secondary-container"
                : "border border-border bg-card text-ink-secondary hover:bg-surface-soft hover:text-ink"
            }`}
          >
            {selected && (
              <motion.span
                layoutId={reducedMotion ? undefined : "platform-category-chip"}
                transition={SNAPPY_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border border-accent/25 bg-secondary-container shadow-elevation-1"
              />
            )}
            <span className="relative z-10">{option.label}</span>
            <span
              className={`relative z-10 rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${
                selected
                  ? "bg-card/80 text-on-secondary-container"
                  : "bg-surface-high text-ink-muted"
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
