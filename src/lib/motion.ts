import type { Transition, Variants } from "motion/react";

/** M3 Emphasized Decelerate curve — crisp, confident entry without floatiness */
export const EMPHASIZED_EASE = [0.16, 1, 0.3, 1] as const;

/** M3 Emphasized Accelerate curve — quick clean exit */
export const EXIT_EASE = [0.4, 0, 1, 1] as const;

/** Snappy spring for pills, segmented controls, and nav indicators */
export const SNAPPY_SPRING: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 38,
  mass: 0.85,
};

/** Smooth spring for layout transitions and card reveals */
export const SMOOTH_SPRING: Transition = {
  type: "spring",
  stiffness: 360,
  damping: 32,
  mass: 0.9,
};

export const PAGE_TRANSITION: Variants = {
  initial: { opacity: 0, y: 8, scale: 0.996 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.22, ease: EMPHASIZED_EASE },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: 0.11, ease: EXIT_EASE },
  },
};

export const STAGGER_CONTAINER: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.02,
    },
  },
};

export const STAGGER_ITEM: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: EMPHASIZED_EASE },
  },
};
