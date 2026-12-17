import { X } from "./Icons";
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
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="relative max-h-[min(760px,calc(100vh-32px))] w-full overflow-y-auto border border-line-strong bg-surface p-6 shadow-overlay"
        style={{ maxWidth: width }}
      >
        {children}
      </section>
    </div>
  );
}

export function CloseButton({ onClick, label = "关闭" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="absolute top-4 right-4 grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
    >
      <X size={15} />
    </button>
  );
}
