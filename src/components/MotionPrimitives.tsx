import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { SNAPPY_SPRING, STAGGER_CONTAINER, STAGGER_ITEM } from "../lib/motion";
import { cn } from "../lib/utils";

/** Stagger container for coordinated entrance of cards and list rows */
export function StaggerGroup({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      variants={reducedMotion ? undefined : STAGGER_CONTAINER}
      initial={reducedMotion ? false : "hidden"}
      animate="visible"
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Individual staggered entrance item */
export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div variants={reducedMotion ? undefined : STAGGER_ITEM} className={className}>
      {children}
    </motion.div>
  );
}

/** Smooth count-up number animation for KPI cards */
export function AnimatedCount({ value, className }: { value: number; className?: string }) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (reducedMotion || prevRef.current === value) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }
    const start = prevRef.current;
    const diff = value - start;
    const duration = 360;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + diff * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, reducedMotion]);

  return <span className={className}>{display}</span>;
}

/** Shared-element sliding pill segmented control */
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  ariaLabel,
  size = "md",
  className,
}: {
  items: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  ariaLabel: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <div className={cn("m3-segmented", className)} role="tablist" aria-label={ariaLabel}>
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              "relative cursor-pointer rounded-full font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              size === "sm" ? "h-7 px-3 text-xs" : "h-7.5 px-3.5 text-[13px]",
              active ? "text-ink" : "text-ink-secondary hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={reducedMotion ? undefined : layoutId}
                transition={SNAPPY_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full bg-card shadow-elevation-1"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
