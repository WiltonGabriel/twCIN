import type { CSSProperties } from "react";
import type {
  EquipmentCondition,
  EquipmentOwnership,
  MovementItem,
  MovementStatus,
  MovementType
} from "./index";

export const OWNERSHIP_LABELS: Record<EquipmentOwnership, string> = {
  proprio_ti: "Próprio do TI",
  estoque: "Em estoque",
  terceiro: "De terceiro / outro setor"
};

export const CONDITION_LABELS: Record<EquipmentCondition, string> = {
  disponivel: "Disponível",
  em_uso: "Em uso",
  manutencao: "Manutenção",
  avaliacao: "Avaliação",
  emprestado: "Emprestado",
  descartado: "Descartado",
  devolvido_dono: "Devolvido ao dono"
};

export const MANUAL_CONDITIONS: EquipmentCondition[] = [
  "disponivel",
  "em_uso",
  "manutencao",
  "avaliacao",
  "descartado"
];

export const BLOCKED_CONDITIONS: EquipmentCondition[] = [
  "manutencao",
  "avaliacao",
  "descartado",
  "devolvido_dono"
];

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  entrada: "Entrada no TI",
  saida: "Saída do TI",
  transferencia: "Transferência"
};

export const MOVEMENT_TYPE_SHORT: Record<MovementType, string> = {
  entrada: "Entrada",
  saida: "Saída",
  transferencia: "Transferência"
};

export const MOVEMENT_STATUS_LABELS: Record<MovementStatus, string> = {
  agendado: "Agendado",
  recebido: "Recebido no TI",
  em_analise: "Em análise",
  em_manutencao: "Em manutenção",
  aguardando: "Aguardando",
  pronto: "Pronto",
  em_uso: "Com o setor",
  em_andamento: "Em andamento",
  devolvido: "Devolvido",
  encaminhado: "Encaminhado",
  concluido: "Concluído",
  cancelado: "Cancelado"
};

export const ENTRY_STAGE_STATUSES: MovementStatus[] = [
  "recebido",
  "em_analise",
  "em_manutencao",
  "aguardando",
  "pronto"
];

export const CLOSED_STATUSES: MovementStatus[] = ["devolvido", "encaminhado", "concluido", "cancelado"];

export const REASON_PRESETS_BY_TYPE: Record<MovementType, string[]> = {
  entrada: [
    "Problema em sala de aula",
    "Manutenção / verificação",
    "Formatação / configuração",
    "Troca / avaliação técnica",
    "Devolução ou repasse ao TI"
  ],
  saida: [
    "Empréstimo para aula ou evento",
    "Substituição temporária",
    "Instalação em sala / setor",
    "Devolução após manutenção",
    "Reposição de equipamento"
  ],
  transferencia: [
    "Remanejamento entre salas",
    "Transferência entre departamentos",
    "Realocação para evento",
    "Substituição definitiva"
  ]
};

export const CATEGORY_PRESETS: string[] = [
  "Computador",
  "Notebook",
  "Monitor",
  "Projetor",
  "Impressora",
  "Periférico",
  "Cabo / Adaptador",
  "Rede",
  "Outro"
];

export function conditionStyle(status: EquipmentCondition): CSSProperties {
  if (status === "disponivel") return { backgroundColor: "var(--ok-soft)", color: "var(--ok)" };
  if (status === "manutencao" || status === "avaliacao") return { backgroundColor: "var(--warn-soft)", color: "var(--warn)" };
  if (status === "descartado") return { backgroundColor: "var(--cin-red-soft)", color: "var(--cin-red)" };
  if (status === "devolvido_dono") return { backgroundColor: "var(--surface-alt)", color: "var(--text-muted)" };
  return { backgroundColor: "var(--brand-soft)", color: "var(--brand)" };
}

export function isMovementScheduled(m: Pick<MovementItem, "status">): boolean {
  return m.status === "agendado";
}

export function isMovementClosed(m: Pick<MovementItem, "status">): boolean {
  return CLOSED_STATUSES.includes(m.status);
}

export function isMovementOpen(m: Pick<MovementItem, "status">): boolean {
  return !isMovementScheduled(m) && !isMovementClosed(m);
}

export function isOverdue(
  m: Pick<MovementItem, "movement_type" | "status" | "due_at" | "is_permanent">,
  now = Date.now()
): boolean {
  return (
    m.movement_type === "saida" &&
    m.status === "em_uso" &&
    !m.is_permanent &&
    Boolean(m.due_at) &&
    new Date(m.due_at as string).getTime() < now
  );
}

export function isScheduleOverdue(m: Pick<MovementItem, "status" | "scheduled_at" | "out_at">, now = Date.now()): boolean {
  if (m.status !== "agendado") return false;
  const target = m.scheduled_at || m.out_at;
  return Boolean(target) && new Date(target).getTime() < now;
}

export function daysOverdue(m: Pick<MovementItem, "due_at" | "scheduled_at" | "status" | "out_at">, now = Date.now()): number {
  const target = m.status === "agendado" ? m.scheduled_at || m.out_at : m.due_at;
  if (!target) return 0;
  return Math.max(0, Math.floor((now - new Date(target).getTime()) / (24 * 60 * 60 * 1000)));
}

export function movementStatusLabel(
  m: Pick<MovementItem, "movement_type" | "status" | "due_at" | "scheduled_at" | "out_at" | "is_permanent">,
  now = Date.now()
): string {
  if (m.status === "agendado") {
    return isScheduleOverdue(m, now) ? "Agendamento atrasado" : "Agendado";
  }
  if (m.movement_type === "saida" && m.status === "em_uso") {
    if (isOverdue(m, now)) return "Devolução atrasada";
    return m.is_permanent ? "Instalação fixa" : "Emprestado";
  }
  return MOVEMENT_STATUS_LABELS[m.status] ?? m.status;
}

export function movementStatusStyle(
  m: Pick<MovementItem, "movement_type" | "status" | "due_at" | "scheduled_at" | "out_at" | "is_permanent">,
  now = Date.now()
): CSSProperties {
  if (m.status === "agendado") {
    return isScheduleOverdue(m, now)
      ? { backgroundColor: "var(--cin-red-soft)", color: "var(--cin-red)" }
      : { backgroundColor: "var(--surface-alt)", color: "var(--text-muted)", border: "1px dashed var(--border)" };
  }
  if (m.status === "devolvido" || m.status === "concluido" || m.status === "pronto") {
    return { backgroundColor: "var(--ok-soft)", color: "var(--ok)" };
  }
  if (m.status === "encaminhado") {
    return { backgroundColor: "var(--brand-soft)", color: "var(--brand)" };
  }
  if (m.status === "cancelado") {
    return { backgroundColor: "var(--surface-alt)", color: "var(--text-muted)" };
  }
  if (isOverdue(m, now)) {
    return { backgroundColor: "var(--cin-red-soft)", color: "var(--cin-red)" };
  }
  if (m.status === "em_manutencao" || m.status === "em_analise" || m.status === "aguardando" || m.status === "recebido") {
    return { backgroundColor: "var(--warn-soft)", color: "var(--warn)" };
  }
  if (m.status === "em_uso" && m.is_permanent) {
    return { backgroundColor: "var(--surface-alt)", color: "var(--text)" };
  }
  return { backgroundColor: "var(--brand-soft)", color: "var(--brand)" };
}

export function movementTypeStyle(type: MovementType): CSSProperties {
  if (type === "entrada") return { backgroundColor: "var(--warn-soft)", color: "var(--warn)" };
  if (type === "saida") return { backgroundColor: "var(--brand-soft)", color: "var(--brand)" };
  return { backgroundColor: "var(--ok-soft)", color: "var(--ok)" };
}

export function movementFlowSummary(
  m: Pick<MovementItem, "origin_name" | "origin_location" | "destination_name" | "destination_location" | "sector_name">
): string {
  const origin = [m.origin_name, m.origin_location].filter(Boolean).join(" · ");
  const dest = [m.destination_name || m.sector_name, m.destination_location].filter(Boolean).join(" · ");
  if (origin && dest) return `${origin} → ${dest}`;
  return dest || origin || "-";
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("pt-BR");
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
