import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "../Icons";
import { cn } from "../../lib/utils";

const SelectRoot = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;
const SelectValue = SelectPrimitive.Value;

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> & {
    size?: "sm" | "md";
  }
>(({ className, children, size = "md", ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      "group inline-flex shrink-0 cursor-pointer items-center justify-between gap-2 rounded-full border border-line bg-surface font-medium text-ink shadow-elevation-1 transition-[background-color,border-color,box-shadow] duration-150 hover:border-line-strong hover:bg-surface-soft focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/18 focus:outline-none data-[placeholder]:text-ink-muted data-[state=open]:border-line-strong data-[state=open]:bg-surface-soft disabled:cursor-not-allowed disabled:opacity-50 [&>span]:min-w-0 [&>span]:truncate [&>span]:text-left",
      size === "sm" ? "h-8.5 pr-3 pl-3.5 text-[13px]" : "h-10 pr-3.5 pl-4 text-sm",
      className,
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown
        size={14}
        aria-hidden="true"
        className="shrink-0 text-ink-muted transition-transform duration-150 group-data-[state=open]:rotate-180"
      />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
));
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(
  (
    { className, children, position = "popper", sideOffset = 6, collisionPadding = 8, ...props },
    ref,
  ) => (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        ref={ref}
        data-cr-select-portal=""
        position={position}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          "cr-popover relative z-[60] flex max-h-72 min-w-[var(--radix-select-trigger-width)] max-w-[min(420px,calc(100vw-24px))] flex-col overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-overlay",
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="min-h-0 flex-1 overflow-y-auto p-0.5">
          {children}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  ),
);
SelectContent.displayName = SelectPrimitive.Content.displayName;

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn(
      "px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-[0.03em] text-ink-muted",
      className,
    )}
    {...props}
  />
));
SelectLabel.displayName = SelectPrimitive.Label.displayName;

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex min-h-8.5 w-full cursor-pointer items-center rounded-sm py-1.5 pr-8 pl-2.5 text-[13px] font-medium text-ink-secondary outline-none select-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-hover data-[highlighted]:text-ink data-[state=checked]:bg-secondary-container/60 data-[state=checked]:text-ink data-[state=checked]:data-[highlighted]:bg-hover",
      className,
    )}
    {...props}
  >
    <span className="absolute right-2.5 flex h-3.5 w-3.5 items-center justify-center text-accent">
      <SelectPrimitive.ItemIndicator>
        <Check size={14} strokeWidth={2.2} />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
));
SelectItem.displayName = SelectPrimitive.Item.displayName;

export {
  SelectRoot,
  SelectGroup,
  SelectLabel,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectItem,
};
