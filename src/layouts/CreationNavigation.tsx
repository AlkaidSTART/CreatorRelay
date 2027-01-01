import { NavLink } from "react-router";
import { ChevronRight, Workflow } from "@/components/Icons";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { SOP_ROUTES } from "@/routes/navigation";

export function CreationNavigation({ expanded, active }: { expanded: boolean; active: boolean }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        data-route-id="creation"
        aria-label="创作流程"
        aria-current={active ? "page" : undefined}
        title={expanded ? undefined : "创作流程"}
        className={`relative flex cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 data-[state=open]:bg-hover/70 ${
          expanded ? "h-9 gap-3 px-3.5 text-[13.5px]" : "h-8.5 w-12 justify-center"
        } ${active ? "font-semibold text-on-secondary-container" : "font-medium text-ink-secondary hover:bg-hover/70 hover:text-ink"}`}
      >
        <Workflow
          size={expanded ? 16 : 18}
          strokeWidth={active ? 2.1 : 1.65}
          className={active ? "text-accent" : "text-ink-muted"}
        />
        {expanded && (
          <>
            创作流程
            <ChevronRight size={14} className="ml-auto text-ink-muted" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label="创作流程子导航"
        side="right"
        align="start"
        sideOffset={8}
        collisionPadding={8}
        className="w-48 max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto rounded-2xl"
      >
        {SOP_ROUTES.map(({ id, label, path, step, icon: Icon }) => (
          <DropdownMenuItem
            key={id}
            asChild
            className="h-10 gap-3 rounded-xl aria-[current=page]:bg-secondary-container aria-[current=page]:font-semibold aria-[current=page]:text-on-secondary-container"
          >
            <NavLink to={path}>
              <Icon size={16} aria-hidden="true" />
              {label}
              <span aria-hidden="true" className="ml-auto text-[11px] tabular-nums text-ink-muted">
                0{step}
              </span>
            </NavLink>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
