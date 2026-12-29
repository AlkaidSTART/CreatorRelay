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
      className="fixed inset-0 z-50 grid place-items-center bg-black/32 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="m3-dialog relative max-h-[min(760px,calc(100vh-32px))] w-full overflow-y-auto p-6"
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
      className="absolute top-4 right-4 grid h-8 w-8 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <X size={16} />
    </button>
  );
}
