import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  priority?: "P0" | "P0/P1" | "P1";
  breadcrumbParent?: string;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, actions }: PageHeaderProps) {
  return (
    <header className="shrink-0 bg-transparent px-7 pt-5 pb-2.5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && (
            <div className="mb-1 text-xs font-medium text-ink-muted">{eyebrow}</div>
          )}
          <h1 className="min-w-0 truncate text-[26px] leading-tight font-semibold tracking-[-0.02em] text-ink">
            {title}
          </h1>
          {description && (
            <p className="mt-1 truncate text-sm text-ink-secondary">{description}</p>
          )}
        </div>
        {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
