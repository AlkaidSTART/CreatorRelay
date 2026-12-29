import { useSlidingIndicator } from "../../../components/MotionPrimitives";
import { filterOptions } from "../model";
import type { usePublishing } from "../hooks/usePublishing";

type Props = ReturnType<typeof usePublishing>["taskFilters"];

export function TaskFilters({ tasks, filter, setFilter }: Props) {
  const { containerRef, indicatorRef, moveIndicator } = useSlidingIndicator(filter);
  return (
    <div
      ref={containerRef}
      className="no-scrollbar relative flex items-center gap-5 overflow-x-auto border-b border-line"
      role="tablist"
      aria-label="任务状态筛选"
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="cr-tab-indicator pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-accent"
      />
      {filterOptions.map((option) => {
        const count =
          option.id === "ALL"
            ? tasks.length
            : tasks.filter((task) => task.status === option.id).length;
        const selected = filter === option.id;
        return (
          <button
            key={option.id}
            data-tab-id={option.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => {
              moveIndicator(option.id);
              setFilter(option.id);
            }}
            className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 pb-3 pt-1 text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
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
