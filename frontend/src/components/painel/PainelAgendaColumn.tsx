import { AlertTriangle, ArrowRight, CalendarClock, Check } from "lucide-react";
import type { MovementItem, PageKey } from "../../types";
import {
  formatDate,
  formatDateTime,
  MOVEMENT_TYPE_SHORT,
  movementFlowSummary,
  movementStatusLabel,
  movementStatusStyle,
  movementTypeStyle
} from "../../types/labels";

export interface PainelAgendaEntry {
  key: string;
  kind: "scheduled" | "due";
  iso: string;
  isOverdue: boolean;
  movement: MovementItem;
}

interface PainelAgendaColumnProps {
  upcomingAgenda: PainelAgendaEntry[];
  recentActivity: MovementItem[];
  overdueCount: number;
  busyId: string | null;
  onNavigate: (page: PageKey) => void;
  onSelectMovement: (m: MovementItem) => void;
  onQuickConfirm: (m: MovementItem) => void;
}

export function PainelAgendaColumn({
  upcomingAgenda,
  recentActivity,
  overdueCount,
  busyId,
  onNavigate,
  onSelectMovement,
  onQuickConfirm
}: PainelAgendaColumnProps) {
  return (
    <div className="lg:col-span-5 space-y-5">
      <section className="tw-card p-4 space-y-3" aria-labelledby="panel-agenda">
        <div className="flex items-center justify-between gap-2">
          <h2 id="panel-agenda" className="text-sm font-semibold flex items-center gap-2">
            {overdueCount > 0 ? (
              <AlertTriangle className="w-4 h-4" style={{ color: "var(--cin-red)" }} aria-hidden="true" />
            ) : (
              <CalendarClock className="w-4 h-4" style={{ color: "var(--brand)" }} aria-hidden="true" />
            )}
            Agenda próxima e atrasados ({upcomingAgenda.length})
          </h2>
          <button
            type="button"
            className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{ color: "var(--brand)" }}
            onClick={() => onNavigate("calendario")}
          >
            Calendário <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {upcomingAgenda.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Nenhum compromisso agendado ou devolução prevista para os próximos 7 dias.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {upcomingAgenda.slice(0, 8).map((item) => (
              <li
                key={item.key}
                className="tw-card px-3 py-2.5 flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg)",
                  borderStyle: "dashed",
                  borderColor: item.isOverdue ? "var(--cin-red)" : undefined
                }}
              >
                <button type="button" onClick={() => onSelectMovement(item.movement)} className="text-left min-w-0 flex-1 cursor-pointer">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <span style={{ color: item.isOverdue ? "var(--cin-red)" : "var(--brand)" }}>
                      {item.kind === "scheduled" ? "Previsto" : "Devolução"} · {formatDate(item.iso)}
                    </span>
                    {item.isOverdue && (
                      <span className="tw-badge" style={{ backgroundColor: "var(--cin-red-soft)", color: "var(--cin-red)" }}>
                        Atrasado
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold truncate">{item.movement.equipment_name}</div>
                  <div className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                    {movementFlowSummary(item.movement)}
                  </div>
                </button>
                {item.kind === "scheduled" && (
                  <button
                    type="button"
                    disabled={busyId === item.movement.client_uuid}
                    onClick={() => onQuickConfirm(item.movement)}
                    className="tw-btn tw-btn-sm shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" /> Confirmar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="tw-card p-4 space-y-3" aria-labelledby="panel-recent">
        <h2 id="panel-recent" className="text-sm font-semibold">Atividade recente</h2>
        {recentActivity.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Nenhuma movimentação registrada ainda.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {recentActivity.map((m) => (
              <li key={m.client_uuid}>
                <button
                  type="button"
                  onClick={() => onSelectMovement(m)}
                  className="w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                      <span className="tw-badge" style={movementTypeStyle(m.movement_type)}>
                        {MOVEMENT_TYPE_SHORT[m.movement_type]}
                      </span>
                      <span className="truncate">{m.equipment_name}</span>
                    </div>
                    <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                      {m.reason || movementFlowSummary(m)} · {formatDateTime(m.updated_at)}
                    </div>
                  </div>
                  <span className="tw-badge shrink-0" style={movementStatusStyle(m)}>
                    {movementStatusLabel(m)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
