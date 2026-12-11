import { useEffect, useRef } from "react";
import { AlertTriangle, X } from "lucide-react";
import { trapDialogTabFocus } from "../../lib/useDialogAccessibility";

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  returnFocusElement?: HTMLElement | null;
}

export function ConfirmDialog({ title, message, confirmLabel, onCancel, onConfirm, returnFocusElement }: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const activeDialog = dialog;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const nativeModal = typeof activeDialog.showModal === "function";
    if (nativeModal) {
      activeDialog.showModal();
      cancelButtonRef.current?.focus();
    } else {
      // Test/legacy fallback: native modal focus behavior is unavailable.
      activeDialog.setAttribute("open", "");
      cancelButtonRef.current?.focus();
    }

    function handleKeyboard(event: KeyboardEvent) {
      if (!nativeModal && event.key === "Escape") {
        event.preventDefault();
        onCancelRef.current();
        return;
      }
      trapDialogTabFocus(event, activeDialog);
    }
    document.addEventListener("keydown", handleKeyboard);
    return () => {
      document.removeEventListener("keydown", handleKeyboard);
      if (activeDialog.open && nativeModal) activeDialog.close();
      else activeDialog.removeAttribute("open");
      const focusTarget = returnFocusElement ?? previousFocus;
      window.setTimeout(() => {
        if (focusTarget?.isConnected) focusTarget.focus();
      }, 0);
    };
  }, [returnFocusElement]);

  return (
    <dialog aria-labelledby="confirm-dialog-title" className="confirm-dialog max-w-md" onCancel={() => onCancel()} ref={dialogRef}>
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700"><AlertTriangle size={17} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-slate-950" id="confirm-dialog-title">{title}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
        </div>
        <button aria-label="Close dialog" className="icon-button" onClick={onCancel} type="button"><X size={16} /></button>
      </div>
      <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
        <button autoFocus className="secondary-button" onClick={onCancel} ref={cancelButtonRef} type="button">Cancel</button>
        <button className="danger-button" onClick={onConfirm} type="button">{confirmLabel}</button>
      </div>
    </dialog>
  );
}
