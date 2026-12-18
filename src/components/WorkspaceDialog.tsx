import { useLayoutEffect, useRef, type ReactNode } from "react";

export function WorkspaceDialog({
  label,
  onDismiss,
  children,
}: {
  label: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input[type="text"], input:not([type])')?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
      className="m-auto h-[min(620px,80vh)] w-[min(560px,90vw)] overflow-hidden rounded-panel border border-line bg-surface text-ink shadow-overlay backdrop:bg-black/25"
    >
      <div className="flex h-full min-h-0 flex-col">{children}</div>
    </dialog>
  );
}
