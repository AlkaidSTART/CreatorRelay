import { useSlidingIndicator } from "../../../components/MotionPrimitives";
import { categoryFilterOptions } from "../model";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["categoryFilters"];

export function CategoryFilters({ accounts, categoryFilter, setCategoryFilter }: Props) {
  const { containerRef, indicatorRef, moveIndicator } = useSlidingIndicator(categoryFilter);
  return (
    <div
      ref={containerRef}
      className="no-scrollbar relative flex items-center gap-5 overflow-x-auto border-b border-line"
      role="tablist"
      aria-label="平台类型筛选"
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="cr-tab-indicator pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-accent"
      />
      {categoryFilterOptions.map((option) => {
        const count =
          option.id === "ALL"
            ? accounts.length
            : accounts.filter((account) => account.category === option.id).length;
        const selected = categoryFilter === option.id;
        return (
          <button
            key={option.id}
            data-tab-id={option.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => {
              moveIndicator(option.id);
              setCategoryFilter(option.id);
            }}
            className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 pt-1 pb-3 text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
              selected ? "font-semibold text-ink" : "font-medium text-ink-secondary hover:text-ink"
            }`}
          >
            <span>{option.label}</span>
            <span className={`text-xs tabular-nums ${selected ? "text-accent" : "text-ink-faint"}`}>
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
