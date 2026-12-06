import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Excluir",
  danger = true,
  busy = false,
  error = null,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const handleClose = () => {
      d.returnValue = "";
      onCancel();
    };
    d.addEventListener("close", handleClose);
    return () => d.removeEventListener("close", handleClose);
  }, [onCancel]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="m-auto w-[min(94vw,440px)] rounded-xl p-5 shadow-xl"
    >
      {open && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: "var(--border)" }}>
            <h3 id={titleId} className="text-base font-semibold">
              {title}
            </h3>
            <button
              type="button"
              aria-label="Fechar confirmação"
              className="tw-btn tw-btn-sm"
              disabled={busy}
              onClick={onCancel}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <p id={descId} className="text-sm leading-relaxed" style={{ color: "var(--text)" }}>
            {description}
          </p>
          {error && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg text-sm border"
              style={{
                backgroundColor: "var(--cin-red-soft)",
                borderColor: "var(--cin-red)",
                color: "var(--cin-red)"
              }}
            >
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
            <button type="button" className="tw-btn" disabled={busy} onClick={onCancel}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onConfirm()}
              className={`tw-btn ${danger ? "tw-btn-danger" : "tw-btn-primary"}`}
            >
              {busy ? "Processando..." : confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
