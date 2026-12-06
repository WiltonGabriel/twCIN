import { MOVEMENT_TYPE_LABELS, movementStatusLabel } from "../../types/labels";
import type { CalendarEvent, CalendarEventKind } from "../../utils/calendar";

const KIND_LABELS: Record<CalendarEventKind, string> = {
  agendado: "Agendado (previsto)",
  realizado: "Realizado",
  devolucao_prevista: "Devolução prevista",
  devolucao_realizada: "Devolução realizada"
};

function formatDayHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function CalendarAgendaDocument({
  periodLabel,
  events
}: {
  periodLabel: string;
  events: CalendarEvent[];
}) {
  const grouped = new Map<string, CalendarEvent[]>();
  const sorted = [...events].sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.iso.localeCompare(b.iso));
  for (const ev of sorted) {
    const list = grouped.get(ev.dateKey);
    if (list) list.push(ev);
    else grouped.set(ev.dateKey, [ev]);
  }

  const overdueCount = events.filter((ev) => ev.isOverdue).length;
  const plannedCount = events.filter((ev) => ev.isPlanned).length;

  return (
    <div className="space-y-4">
      <div className="text-xs text-slate-600 border border-slate-300 rounded-lg px-3 py-2 bg-slate-50 flex flex-wrap justify-between gap-2">
        <span>
          <strong>Período:</strong> {periodLabel}
        </span>
        <span>
          <strong>Total:</strong> {events.length} item(ns) · <strong>Previstos:</strong> {plannedCount} ·{" "}
          <strong>Em atraso:</strong> {overdueCount}
        </span>
      </div>

      {sorted.length === 0 ? (
        <p className="text-xs text-slate-500">Nenhum evento neste período para o filtro selecionado.</p>
      ) : (
        <div className="space-y-3">
          {Array.from(grouped.entries()).map(([dateKey, dayEvents]) => (
            <div key={dateKey} className="space-y-1.5">
              <h3 className="text-xs font-bold capitalize border-b border-slate-300 pb-1 text-slate-700">
                {formatDayHeading(dateKey)} ({dayEvents.length})
              </h3>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-200">
                    <th scope="col" className="py-1 pr-2">Hora</th>
                    <th scope="col" className="py-1 pr-2">Código / Tipo</th>
                    <th scope="col" className="py-1 pr-2">Equipamento</th>
                    <th scope="col" className="py-1 pr-2">Setor / Responsável</th>
                    <th scope="col" className="py-1">Agenda / Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {dayEvents.map((ev) => {
                    const m = ev.movement;
                    const sectorText = m.department_name || m.destination_name || m.origin_name || m.sector_name || "-";
                    const personText = m.contact_person || m.received_by || "";
                    return (
                      <tr key={ev.id} className="border-b border-slate-100 align-top">
                        <td className="py-1.5 pr-2 font-mono whitespace-nowrap">{formatTime(ev.iso)}</td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">
                          <span className="font-mono font-semibold">{m.document_code}</span>
                          <span className="block text-[11px] text-slate-500">{MOVEMENT_TYPE_LABELS[m.movement_type]}</span>
                        </td>
                        <td className="py-1.5 pr-2">
                          <strong>{m.equipment_name}</strong>
                          {m.patrimony ? <span className="font-mono text-[11px] text-slate-500"> ({m.patrimony})</span> : null}
                          {m.reason ? <div className="text-[11px] text-slate-600">{m.reason}</div> : null}
                        </td>
                        <td className="py-1.5 pr-2">
                          <span>{sectorText}</span>
                          {personText ? <div className="text-[11px] text-slate-500">{personText}</div> : null}
                        </td>
                        <td className="py-1.5">
                          <span>{KIND_LABELS[ev.kind]}</span>
                          <span className="block text-[11px] text-slate-500">
                            {ev.isOverdue ? "EM ATRASO" : movementStatusLabel(m)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
