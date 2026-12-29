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
      className="m3-dialog m-auto h-[min(640px,82vh)] w-[min(580px,92vw)] overflow-hidden p-0 text-ink backdrop:bg-black/32"
    >
      <div className="flex h-full min-h-0 flex-col">{children}</div>
    </dialog>
  );
}
