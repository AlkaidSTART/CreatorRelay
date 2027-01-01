import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { Check } from "./Icons";
import { cn } from "@/lib/utils";

type CheckboxProps = Omit<ComponentPropsWithoutRef<"input">, "type" | "size">;

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { className, ...props },
  ref,
) {
  return (
    <span className={cn("relative inline-flex size-4 shrink-0 align-middle", className)}>
      <input
        {...props}
        ref={ref}
        type="checkbox"
        className="peer m-0 size-full cursor-pointer appearance-none rounded-[4px] border border-ink-muted bg-surface transition-colors checked:border-accent checked:bg-accent hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
      />
      <Check
        aria-hidden="true"
        size={13}
        strokeWidth={3}
        className="pointer-events-none absolute inset-0 m-auto hidden text-accent-on peer-checked:block"
      />
    </span>
  );
});
