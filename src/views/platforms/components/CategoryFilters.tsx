import { categoryFilterOptions } from "../model";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["categoryFilters"];

export function CategoryFilters({ accounts, categoryFilter, setCategoryFilter }: Props) {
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
            className={`inline-flex h-8.5 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
              selected
                ? "bg-secondary-container text-on-secondary-container"
                : "border border-line bg-surface text-ink-secondary hover:bg-surface-soft hover:text-ink"
            }`}
          >
            <span>{option.label}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${
                selected
                  ? "bg-surface/65 text-on-secondary-container"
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
