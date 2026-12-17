import { Button } from "../../../components/Button";
import { filterOptions } from "../model";
import type { usePublishing } from "../hooks/usePublishing";

type Props = ReturnType<typeof usePublishing>["taskFilters"];

export function TaskFilters({ tasks, filter, setFilter }: Props) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="任务状态筛选">
      {filterOptions.map((option) => {
        const count =
          option.id === "ALL"
            ? tasks.length
            : tasks.filter((task) => task.status === option.id).length;
        const selected = filter === option.id;
        return (
          <Button
            key={option.id}
            role="tab"
            aria-selected={selected}
            size="sm"
            variant={selected ? "primary" : "secondary"}
            onClick={() => setFilter(option.id)}
          >
            <span>{option.label}</span>
            <span className={selected ? "opacity-80" : "text-ink-muted"}>{count}</span>
          </Button>
        );
      })}
    </div>
  );
}
