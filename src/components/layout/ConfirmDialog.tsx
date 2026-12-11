import { AlertTriangle, X } from "lucide-react";
import { useDialogAccessibility } from "../../lib/useDialogAccessibility";

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({ title, message, confirmLabel, onCancel, onConfirm }: ConfirmDialogProps) {
  const dialogRef = useDialogAccessibility<HTMLElement>(onCancel);
  return (
    <div className="modal-backdrop">
      <section aria-labelledby="confirm-dialog-title" aria-modal="true" className="dialog-card max-w-md" ref={dialogRef} role="alertdialog" tabIndex={-1}>
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700"><AlertTriangle size={17} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-slate-950" id="confirm-dialog-title">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
          </div>
          <button aria-label="Close dialog" className="icon-button" onClick={onCancel} type="button"><X size={16} /></button>
        </div>
        <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button className="secondary-button" onClick={onCancel} type="button">Cancel</button>
          <button className="danger-button" onClick={onConfirm} type="button">{confirmLabel}</button>
        </div>
      </section>
    </div>
  );
}
