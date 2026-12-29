import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { STAGGER_CONTAINER, STAGGER_ITEM } from "../lib/motion";
import { cn } from "../lib/utils";

/** Accumulate offsetTop/offsetLeft relative to a positioned ancestor without getBoundingClientRect(). */
export function getOffsetWithin(el: HTMLElement, container: HTMLElement) {
  let top = 0;
  let left = 0;
  let node: HTMLElement | null = el;
  while (node && node !== container) {
    top += node.offsetTop;
    left += node.offsetLeft;
    node = node.offsetParent as HTMLElement | null;
  }
  if (node !== container) return null;
  return { top, left, width: el.offsetWidth, height: el.offsetHeight };
}

/**
 * Lightweight CSS sliding horizontal indicator driven directly via DOM refs.
 * Avoids Framer Motion `layoutId` cross-tree measurements on route transitions.
 */
export function useSlidingIndicator(activeKey: string, selectorAttr = "data-tab-id") {
  const containerRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const lastKeyRef = useRef<string | null>(null);

  const sync = useCallback(
    (key: string, animate: boolean) => {
      const container = containerRef.current;
      const indicator = indicatorRef.current;
      if (!container || !indicator) {
        lastKeyRef.current = null;
        return;
      }
      if (!key) {
        indicator.style.opacity = "0";
        lastKeyRef.current = null;
        return;
      }
      const activeEl = container.querySelector<HTMLElement>(`[${selectorAttr}="${key}"]`);
      const offset = activeEl ? getOffsetWithin(activeEl, container) : null;
      if (!offset) {
        indicator.style.opacity = "0";
        lastKeyRef.current = null;
        return;
      }
      indicator.classList.toggle("cr-tab-indicator-animate", animate);
      indicator.style.width = `${offset.width}px`;
      indicator.style.transform = `translate3d(${offset.left}px, 0, 0)`;
      indicator.style.opacity = "1";
      lastKeyRef.current = key;
    },
    [selectorAttr],
  );

  useLayoutEffect(() => {
    if (!containerRef.current || !indicatorRef.current || !activeKey) {
      lastKeyRef.current = null;
      return;
    }
    const animate = lastKeyRef.current !== null && lastKeyRef.current !== activeKey;
    if (lastKeyRef.current === activeKey) return;
    sync(activeKey, animate);
  }, [activeKey, sync]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (lastKeyRef.current !== null) sync(lastKeyRef.current, false);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [sync]);

  return { containerRef, indicatorRef, moveIndicator: (key: string) => sync(key, true) };
}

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

/** Shared-element sliding pill segmented control (CSS/ref-driven, no layoutId overhead) */
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  size = "md",
  className,
}: {
  items: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  layoutId?: string;
  ariaLabel: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const { containerRef, indicatorRef, moveIndicator } = useSlidingIndicator(value);
  return (
    <div
      ref={containerRef}
      className={cn("m3-segmented relative", className)}
      role="tablist"
      aria-label={ariaLabel}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className={cn(
          "cr-tab-indicator pointer-events-none absolute top-[3px] left-0 rounded-full bg-card shadow-elevation-1",
          size === "sm" ? "h-7" : "h-7.5",
        )}
      />
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            data-tab-id={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              moveIndicator(item.id);
              onChange(item.id);
            }}
            className={cn(
              "relative z-10 cursor-pointer rounded-full font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              size === "sm" ? "h-7 px-3 text-xs" : "h-7.5 px-3.5 text-[13px]",
              active ? "text-ink" : "text-ink-secondary hover:text-ink",
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
