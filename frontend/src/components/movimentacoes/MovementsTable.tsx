import { Check, Eye, Pencil, Printer, Trash2, Undo2 } from "lucide-react";
import type { MovementItem } from "../../types";
import {
  formatDate,
  formatDateTime,
  isOverdue,
  isScheduleOverdue,
  MOVEMENT_TYPE_SHORT,
  movementFlowSummary,
  movementStatusLabel,
  movementStatusStyle,
  movementTypeStyle
} from "../../types/labels";

interface MovementsTableProps {
  items: MovementItem[];
  isScheduledTab: boolean;
  busyId: string | null;
  online?: boolean;
  onSelectMovement: (m: MovementItem) => void;
  onEditMovement?: (m: MovementItem) => void;
  onDeleteMovement?: (m: MovementItem) => void;
  onQuickConfirm: (m: MovementItem) => void;
  onQuickReturn: (m: MovementItem) => void;
  onPrintSingle: (m: MovementItem) => void;
}

export function MovementsTable({
  items,
  isScheduledTab,
  busyId,
  online = true,
  onSelectMovement,
  onEditMovement,
  onDeleteMovement,
  onQuickConfirm,
  onQuickReturn,
  onPrintSingle
}: MovementsTableProps) {
  if (items.length === 0) {
    return (
      <p className="text-sm py-8 text-center" style={{ color: "var(--text-muted)" }}>
        Nenhuma movimentação encontrada com esses critérios.
      </p>
    );
  }

  return (
    <div className="table-wrapper" role="region" aria-label="Lista de movimentações" tabIndex={0}>
      <table className="tw-table responsive-table">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Tipo / Fluxo</th>
            <th scope="col">Motivo</th>
            <th scope="col">{isScheduledTab ? "Previsão" : "Data"}</th>
            <th scope="col">Situação</th>
            <th scope="col"><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((m) => {
            const overdue = isOverdue(m) || isScheduleOverdue(m);
            return (
              <tr key={m.client_uuid}>
                <td data-label="Item">
                  <button
                    type="button"
                    onClick={() => onSelectMovement(m)}
                    className="text-left cursor-pointer hover:underline"
                  >
                    <div className="font-semibold">{m.equipment_name}</div>
                    <div className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                      {m.document_code}
                      {m.patrimony ? ` · ${m.patrimony}` : ""}
                      {m.serial_number ? ` · SN ${m.serial_number}` : ""}
                      {m._pendingSync && <span style={{ color: "var(--warn)" }}> · pendente sync</span>}
                    </div>
                  </button>
                </td>
                <td data-label="Tipo / Fluxo">
                  <span className="tw-badge mb-1" style={movementTypeStyle(m.movement_type)}>
                    {MOVEMENT_TYPE_SHORT[m.movement_type]}
                  </span>
                  <div className="text-xs">{movementFlowSummary(m)}</div>
                  {m.contact_person && (
                    <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      Resp.: {m.contact_person}
                    </div>
                  )}
                </td>
                <td data-label="Motivo">
                  <div className="text-xs max-w-[260px] line-clamp-2">
                    {m.reason || <span style={{ color: "var(--text-muted)" }}>-</span>}
                  </div>
                </td>
                <td data-label="Data">
                  <div className="text-xs" style={overdue ? { color: "var(--cin-red)", fontWeight: 600 } : undefined}>
                    {m.status === "agendado"
                      ? `Prev.: ${formatDateTime(m.scheduled_at || m.out_at)}`
                      : formatDateTime(m.out_at)}
                  </div>
                  {m.due_at && m.status !== "devolvido" && m.status !== "cancelado" && (
                    <div className="text-[11px]" style={{ color: isOverdue(m) ? "var(--cin-red)" : "var(--text-muted)" }}>
                      Dev. prev.: {formatDate(m.due_at)}
                    </div>
                  )}
                  {(m.completed_at || m.returned_at) && (
                    <div className="text-[11px]" style={{ color: "var(--ok)" }}>
                      Conc.: {formatDateTime(m.completed_at || m.returned_at)}
                    </div>
                  )}
                </td>
                <td data-label="Situação">
                  <span className="tw-badge" style={movementStatusStyle(m)}>
                    {movementStatusLabel(m)}
                  </span>
                </td>
                <td>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <button type="button" className="tw-btn tw-btn-sm" onClick={() => onSelectMovement(m)}>
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Abrir
                    </button>
                    {m.status === "agendado" && (
                      <button
                        type="button"
                        disabled={busyId === m.client_uuid}
                        className="tw-btn tw-btn-sm tw-btn-ok"
                        onClick={() => onQuickConfirm(m)}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" /> Confirmar
                      </button>
                    )}
                    {(m.status === "em_uso" || m.status === "pronto") && (
                      <button
                        type="button"
                        disabled={busyId === m.client_uuid}
                        className="tw-btn tw-btn-sm tw-btn-ok"
                        onClick={() => onQuickReturn(m)}
                      >
                        <Undo2 className="w-3.5 h-3.5" aria-hidden="true" /> Devolver
                      </button>
                    )}
                    <button
                      type="button"
                      className="tw-btn tw-btn-sm"
                      aria-label={`PDF de ${m.document_code}`}
                      title="Gerar PDF"
                      onClick={() => onPrintSingle(m)}
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    {onEditMovement && (
                      <button
                        type="button"
                        className="tw-btn tw-btn-sm"
                        aria-label={`Editar ${m.document_code}`}
                        title="Editar"
                        onClick={() => onEditMovement(m)}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                    {onDeleteMovement && (
                      <button
                        type="button"
                        className="tw-btn tw-btn-sm tw-btn-danger"
                        disabled={!online || m.id <= 0 || busyId === m.client_uuid}
                        aria-label={`Excluir ${m.document_code}`}
                        title={
                          !online
                            ? "Exige conexão para excluir"
                            : m.id <= 0
                              ? "Aguarde a sincronização para excluir"
                              : "Excluir movimentação"
                        }
                        onClick={() => onDeleteMovement(m)}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
