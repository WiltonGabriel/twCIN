import { Pencil, Trash2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { CatalogEquipment, MovementItem } from "../../types";
import { formatDateTime, movementStatusLabel, movementStatusStyle } from "../../types/labels";

interface EquipmentDetailModalProps {
  equipment: CatalogEquipment | null;
  movements: MovementItem[];
  online?: boolean;
  isOut?: boolean;
  onEdit?: (eq: CatalogEquipment) => void;
  onDelete?: (eq: CatalogEquipment) => void;
  onSelectMovement: (m: MovementItem) => void;
  onClose: () => void;
}

export function EquipmentDetailModal({
  equipment,
  movements,
  online = true,
  isOut = false,
  onEdit,
  onDelete,
  onSelectMovement,
  onClose
}: EquipmentDetailModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (equipment && !d.open) d.showModal();
    else if (!equipment && d.open) d.close();
  }, [equipment]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const handleClose = () => {
      d.returnValue = "";
      onClose();
    };
    d.addEventListener("close", handleClose);
    return () => d.removeEventListener("close", handleClose);
  }, [onClose]);

  return (
    <dialog ref={ref} aria-labelledby="det-eq-title" className="m-auto w-[min(96vw,640px)] max-h-[90vh] rounded-xl p-0 overflow-auto shadow-xl">
      {equipment && (
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--border)" }}>
            <div>
              <h2 id="det-eq-title" className="text-base font-semibold">{equipment.name}</h2>
              <p className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>{equipment.patrimony || "Sem patrimônio"}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onEdit && (
                <button
                  type="button"
                  className="tw-btn tw-btn-sm"
                  onClick={() => {
                    onClose();
                    onEdit(equipment);
                  }}
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Editar
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  className="tw-btn tw-btn-sm tw-btn-danger"
                  disabled={!online || equipment.id <= 0 || isOut}
                  onClick={() => {
                    onClose();
                    onDelete(equipment);
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Excluir
                </button>
              )}
              <button type="button" aria-label="Fechar" className="tw-btn tw-btn-sm" onClick={onClose}>
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
              Histórico de movimentações ({movements.length})
            </h3>
            {movements.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>Nenhuma movimentação vinculada a este item.</p>
            ) : (
              <ul className="space-y-1.5">
                {movements.map((m) => (
                  <li key={m.client_uuid}>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectMovement(m);
                      }}
                      className="w-full text-left tw-card px-3 py-2 flex items-center justify-between gap-2 cursor-pointer"
                      style={{ backgroundColor: "var(--bg)" }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          <span className="font-mono mr-1.5" style={{ color: "var(--text-muted)" }}>{m.document_code}</span>
                          {m.reason || `${m.origin_name} → ${m.destination_name}`}
                        </div>
                        <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{formatDateTime(m.out_at)}</div>
                      </div>
                      <span className="tw-badge shrink-0" style={movementStatusStyle(m)}>{movementStatusLabel(m)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
