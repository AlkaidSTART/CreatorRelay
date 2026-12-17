import { Button } from "../../../components/Button";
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
          <Button
            key={option.id}
            role="tab"
            aria-selected={selected}
            size="sm"
            variant={selected ? "primary" : "secondary"}
            onClick={() => setCategoryFilter(option.id)}
          >
            <span>{option.label}</span>
            <span className={selected ? "opacity-80" : "text-ink-muted"}>{count}</span>
          </Button>
        );
      })}
    </div>
  );
}
