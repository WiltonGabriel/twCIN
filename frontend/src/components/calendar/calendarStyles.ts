import type { CSSProperties } from "react";
import { MOVEMENT_TYPE_SHORT } from "../../types/labels";
import type { CalendarEvent } from "../../utils/calendar";

export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function eventChipStyle(ev: CalendarEvent): CSSProperties {
  if (ev.isOverdue) {
    return {
      backgroundColor: "var(--cin-red-soft)",
      color: "var(--cin-red)",
      border: ev.isPlanned ? "1px dashed var(--cin-red)" : "1px solid var(--cin-red)"
    };
  }
  if (ev.kind === "agendado") {
    return {
      backgroundColor: "var(--surface-alt)",
      color: "var(--brand)",
      border: "1px dashed var(--brand)"
    };
  }
  if (ev.kind === "devolucao_prevista") {
    return {
      backgroundColor: "var(--warn-soft)",
      color: "var(--warn)",
      border: "1px dashed var(--warn)"
    };
  }
  if (ev.kind === "devolucao_realizada") {
    return {
      backgroundColor: "var(--ok-soft)",
      color: "var(--ok)",
      border: "1px solid transparent"
    };
  }
  if (ev.movement.movement_type === "entrada") {
    return {
      backgroundColor: "var(--warn-soft)",
      color: "var(--warn)",
      border: "1px solid transparent"
    };
  }
  if (ev.movement.movement_type === "saida") {
    return {
      backgroundColor: "var(--brand-soft)",
      color: "var(--brand)",
      border: "1px solid transparent"
    };
  }
  return {
    backgroundColor: "var(--ok-soft)",
    color: "var(--ok)",
    border: "1px solid transparent"
  };
}

export function eventKindLabel(ev: CalendarEvent): string {
  if (ev.kind === "agendado") return ev.isOverdue ? "Agendamento atrasado" : "Agendado";
  if (ev.kind === "devolucao_prevista") return ev.isOverdue ? "Devolução atrasada" : "Devolução prevista";
  if (ev.kind === "devolucao_realizada") return "Devolvido";
  return MOVEMENT_TYPE_SHORT[ev.movement.movement_type];
}

export function formatDateHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}
