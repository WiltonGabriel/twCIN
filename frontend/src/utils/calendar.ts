import type { MovementItem, MovementType } from "../types";
import { isOverdue, isScheduleOverdue } from "../types/labels";
import { isoToLocalDate, localDate } from "./dateInput";

export type CalendarEventKind =
  | "agendado"
  | "realizado"
  | "devolucao_prevista"
  | "devolucao_realizada";

export interface CalendarEvent {
  id: string;
  dateKey: string; // YYYY-MM-DD local
  iso: string;
  kind: CalendarEventKind;
  isPlanned: boolean;
  isOverdue: boolean;
  movement: MovementItem;
  label: string;
}

export function buildCalendarEvents(movements: MovementItem[], now = Date.now()): CalendarEvent[] {
  const events: CalendarEvent[] = [];

  for (const m of movements) {
    if (m.status === "agendado") {
      const iso = m.scheduled_at || m.out_at;
      const dateKey = isoToLocalDate(iso);
      if (dateKey) {
        events.push({
          id: `${m.client_uuid}:agendado`,
          dateKey,
          iso,
          kind: "agendado",
          isPlanned: true,
          isOverdue: isScheduleOverdue(m, now),
          movement: m,
          label: `Agendado: ${m.equipment_name}`
        });
      }
      continue;
    }

    if (m.status === "cancelado") {
      continue;
    }

    const occurredKey = isoToLocalDate(m.out_at);
    if (occurredKey) {
      events.push({
        id: `${m.client_uuid}:realizado`,
        dateKey: occurredKey,
        iso: m.out_at,
        kind: "realizado",
        isPlanned: false,
        isOverdue: false,
        movement: m,
        label: m.equipment_name
      });
    }

    const completedIso = m.completed_at || m.returned_at;
    if (m.status === "devolvido" && completedIso) {
      const retKey = isoToLocalDate(completedIso);
      if (retKey && retKey !== occurredKey) {
        events.push({
          id: `${m.client_uuid}:devolvido`,
          dateKey: retKey,
          iso: completedIso,
          kind: "devolucao_realizada",
          isPlanned: false,
          isOverdue: false,
          movement: m,
          label: `Devolvido: ${m.equipment_name}`
        });
      }
    } else if (m.due_at && (m.status === "em_uso" || m.status === "recebido" || m.status === "em_analise" || m.status === "em_manutencao" || m.status === "aguardando" || m.status === "pronto")) {
      const dueKey = isoToLocalDate(m.due_at);
      if (dueKey) {
        events.push({
          id: `${m.client_uuid}:due`,
          dateKey: dueKey,
          iso: m.due_at,
          kind: "devolucao_prevista",
          isPlanned: true,
          isOverdue: isOverdue(m, now),
          movement: m,
          label: `Devolução prevista: ${m.equipment_name}`
        });
      }
    }
  }

  return events.sort((a, b) => a.iso.localeCompare(b.iso));
}

export function filterCalendarEvents(
  events: CalendarEvent[],
  options: {
    scope: "todos" | "agendados" | "realizados" | "devolucoes";
    movementType: "all" | MovementType;
  }
): CalendarEvent[] {
  return events.filter((ev) => {
    if (options.movementType !== "all" && ev.movement.movement_type !== options.movementType) {
      return false;
    }
    if (options.scope === "agendados") return ev.kind === "agendado";
    if (options.scope === "realizados") return ev.kind === "realizado" || ev.kind === "devolucao_realizada";
    if (options.scope === "devolucoes") return ev.kind === "devolucao_prevista" || ev.kind === "devolucao_realizada";
    return true;
  });
}

export interface MonthCell {
  dateKey: string;
  day: number;
  inMonth: boolean;
}

/** Retorna 42 células (6 semanas x 7 dias, começando no domingo) para a grade mensal. */
export function buildMonthGrid(year: number, monthIndex0: number): MonthCell[] {
  const firstDay = new Date(year, monthIndex0, 1);
  const startOffset = firstDay.getDay();
  const gridStart = new Date(year, monthIndex0, 1 - startOffset);
  const cells: MonthCell[] = [];

  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      dateKey: localDate(d),
      day: d.getDate(),
      inMonth: d.getMonth() === monthIndex0
    });
  }
  return cells;
}

export function getWeekDates(anchorDateKey: string): string[] {
  const [y, m, d] = anchorDateKey.split("-").map(Number);
  const anchor = new Date(y, (m || 1) - 1, d || 1);
  const sundayOffset = anchor.getDay();
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - sundayOffset);
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    days.push(localDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
  }
  return days;
}
