import type { MovementItem } from "../../types";
import { formatDate, formatDateTime, isOverdue, isScheduleOverdue } from "../../types/labels";

interface MovementMetadataGridProps {
  movement: MovementItem;
  scheduled: boolean;
  closed: boolean;
}

export function MovementMetadataGrid({ movement, scheduled, closed }: MovementMetadataGridProps) {
  return (
    <>
      <section className="p-3.5 rounded-lg border" style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}>
        <div className="text-[11px] font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--text-muted)" }}>
          Motivo
        </div>
        <p className="text-sm font-medium">
          {movement.reason || <span style={{ color: "var(--text-muted)" }}>Não informado</span>}
        </p>
        {movement.notes && (
          <p
            className="text-xs mt-2 pt-2 border-t whitespace-pre-line"
            style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
          >
            {movement.notes}
          </p>
        )}
      </section>

      <section className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
        <div>
          <span className="block" style={{ color: "var(--text-muted)" }}>Origem</span>
          <strong className="text-sm">{movement.origin_name || "-"}</strong>
          {movement.origin_location && (
            <span className="block" style={{ color: "var(--text-muted)" }}>{movement.origin_location}</span>
          )}
        </div>
        <div>
          <span className="block" style={{ color: "var(--text-muted)" }}>Destino</span>
          <strong className="text-sm">{movement.destination_name || movement.sector_name || "-"}</strong>
          {(movement.destination_location || movement.install_location) && (
            <span className="block" style={{ color: "var(--text-muted)" }}>
              {movement.destination_location || movement.install_location}
            </span>
          )}
        </div>
        <div>
          <span className="block" style={{ color: "var(--text-muted)" }}>Departamento envolvido</span>
          <strong>{movement.department_name || movement.sector_name || "-"}</strong>
        </div>
        <div>
          <span className="block" style={{ color: "var(--text-muted)" }}>Responsável (entrega/receb.)</span>
          <strong>{movement.contact_person || movement.received_by || "-"}</strong>
        </div>
        <div>
          <span className="block" style={{ color: "var(--text-muted)" }}>Patrimônio / Série</span>
          <span className="font-mono">
            {[movement.patrimony, movement.serial_number].filter(Boolean).join(" · ") || "-"}
          </span>
        </div>
        <div>
          <span className="block" style={{ color: "var(--text-muted)" }}>Categoria</span>
          <span>{movement.category || "-"}</span>
        </div>

        {movement.scheduled_at && (
          <div>
            <span className="block" style={{ color: "var(--text-muted)" }}>Data prevista</span>
            <strong style={isScheduleOverdue(movement) ? { color: "var(--cin-red)" } : undefined}>
              {formatDateTime(movement.scheduled_at)}
            </strong>
          </div>
        )}

        {!scheduled && (
          <div>
            <span className="block" style={{ color: "var(--text-muted)" }}>Data efetiva</span>
            <strong>{formatDateTime(movement.out_at)}</strong>
          </div>
        )}

        {movement.due_at && (
          <div>
            <span className="block" style={{ color: "var(--text-muted)" }}>Devolução prevista</span>
            <strong style={isOverdue(movement) ? { color: "var(--cin-red)" } : undefined}>
              {formatDate(movement.due_at)}
            </strong>
          </div>
        )}

        {closed && (movement.completed_at || movement.returned_at || movement.cancelled_at) && (
          <div>
            <span className="block" style={{ color: "var(--text-muted)" }}>
              {movement.status === "cancelado" ? "Cancelado em" : "Concluído / devolvido em"}
            </span>
            <strong>{formatDateTime(movement.completed_at || movement.returned_at || movement.cancelled_at)}</strong>
            {movement.return_person && (
              <span className="block" style={{ color: "var(--text-muted)" }}>
                Com: {movement.return_person}
              </span>
            )}
          </div>
        )}

        <div>
          <span className="block" style={{ color: "var(--text-muted)" }}>Registrado no TI por</span>
          <span>{movement.registered_by_name}</span>
        </div>
      </section>
    </>
  );
}
