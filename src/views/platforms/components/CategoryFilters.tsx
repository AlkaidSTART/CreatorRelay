import { motion, useReducedMotion } from "motion/react";
import { SNAPPY_SPRING } from "../../../lib/motion";
import { categoryFilterOptions } from "../model";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["categoryFilters"];

export function CategoryFilters({ accounts, categoryFilter, setCategoryFilter }: Props) {
  const reducedMotion = useReducedMotion();
  return (
    <div
      className="no-scrollbar flex items-center gap-5 overflow-x-auto border-b border-line"
      role="tablist"
      aria-label="平台类型筛选"
    >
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
            className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 pt-1 pb-3 text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
              selected ? "font-semibold text-ink" : "font-medium text-ink-secondary hover:text-ink"
            }`}
          >
            <span>{option.label}</span>
            <span className={`text-xs tabular-nums ${selected ? "text-accent" : "text-ink-faint"}`}>
              {count}
            </span>
            {selected && (
              <motion.span
                layoutId={reducedMotion ? undefined : "platform-category-underline"}
                transition={SNAPPY_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute right-0 -bottom-px left-0 h-[2px] rounded-full bg-accent"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
