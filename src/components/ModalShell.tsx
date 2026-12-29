import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "./Icons";
import { EMPHASIZED_EASE, EXIT_EASE } from "../lib/motion";

export function ModalShell({
  children,
  onClose,
  width = "520px",
  label,
}: {
  children: React.ReactNode;
  onClose: () => void;
  width?: string;
  label: string;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <AnimatePresence>
      <motion.div
        initial={reducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={reducedMotion ? undefined : { opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="fixed inset-0 z-50 grid place-items-center bg-black/38 p-4 backdrop-blur-[2px]"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
        role="presentation"
      >
        <motion.section
          role="dialog"
          aria-modal="true"
          aria-label={label}
          initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 6 }}
          transition={{ duration: 0.2, ease: EMPHASIZED_EASE }}
          className="m3-dialog relative max-h-[min(760px,calc(100vh-32px))] w-full overflow-y-auto p-6"
          style={{ maxWidth: width }}
        >
          {children}
        </motion.section>
      </motion.div>
    </AnimatePresence>
  );
}

export function CloseButton({ onClick, label = "关闭" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="absolute top-4 right-4 grid h-8 w-8 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <X size={16} />
    </button>
  );
}

export { EXIT_EASE };
