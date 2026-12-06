import { z } from "zod";
import { isoDateTime } from "./common.js";

export const movementTypeEnum = z.enum(["entrada", "saida", "transferencia"]);
export const movementStatusEnum = z.enum([
  "agendado",
  "recebido",
  "em_analise",
  "em_manutencao",
  "aguardando",
  "pronto",
  "em_uso",
  "em_andamento",
  "devolvido",
  "encaminhado",
  "concluido",
  "cancelado"
]);
export const movementOutcomeEnum = z.enum(["devolvido", "encaminhado", "concluido", "cancelado"]);

function normalizeLegacyMovementPayload(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = { ...(raw as Record<string, unknown>) };
  if (obj.movement_type === "emprestimo") {
    obj.movement_type = "saida";
    if (obj.is_permanent === undefined) obj.is_permanent = false;
  } else if (obj.movement_type === "instalacao_fixa") {
    obj.movement_type = "saida";
    if (obj.is_permanent === undefined) obj.is_permanent = true;
  }
  if (obj.status === "ativo" || obj.status === "fixo") {
    obj.status = "em_uso";
  }
  if (obj.occurred_at !== undefined && obj.out_at === undefined) {
    obj.out_at = obj.occurred_at;
  }
  if (obj.expected_return_at !== undefined && obj.due_at === undefined) {
    obj.due_at = obj.expected_return_at;
  }
  return obj;
}

const createMovementBaseSchema = z.object({
  client_uuid: z.string().uuid().optional(),
  movement_type: movementTypeEnum.optional().default("entrada"),
  equipment_id: z.number().int().positive().nullable().optional(),
  equipment_client_uuid: z.string().uuid().nullable().optional(),
  equipment_name: z.string().trim().min(1, "Informe o nome ou identificação do item.").max(160),
  patrimony: z.string().trim().max(80).optional().default(""),
  serial_number: z.string().trim().max(100).optional().default(""),
  category: z.string().trim().max(80).optional().default(""),
  origin_sector_id: z.number().int().positive().nullable().optional(),
  origin_name: z.string().trim().max(120).optional().default(""),
  origin_location: z.string().trim().max(140).optional().default(""),
  destination_sector_id: z.number().int().positive().nullable().optional(),
  destination_name: z.string().trim().max(120).optional().default(""),
  destination_location: z.string().trim().max(140).optional().default(""),
  department_sector_id: z.number().int().positive().nullable().optional(),
  department_name: z.string().trim().max(120).optional().default(""),
  sector_id: z.number().int().positive().nullable().optional(),
  sector_name: z.string().trim().max(120).optional().default(""),
  install_location: z.string().trim().max(140).optional().default(""),
  contact_person: z.string().trim().max(120).optional().default(""),
  received_by: z.string().trim().max(120).optional().default(""),
  reason: z.string().trim().max(500).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
  is_permanent: z.boolean().optional().default(false),
  status: movementStatusEnum.optional(),
  out_at: isoDateTime("Data/hora da movimentação inválida.").optional(),
  scheduled_at: isoDateTime("Data/hora agendada inválida.").nullable().optional(),
  due_at: isoDateTime("Previsão de devolução inválida.").nullable().optional(),
  parent_movement_id: z.number().int().positive().nullable().optional()
});

export const createMovementSchema = z.preprocess(normalizeLegacyMovementPayload, createMovementBaseSchema);

const updateMovementBaseSchema = z.object({
  movement_type: movementTypeEnum.optional(),
  equipment_id: z.number().int().positive().nullable().optional(),
  equipment_client_uuid: z.string().uuid().nullable().optional(),
  equipment_name: z.string().trim().min(1).max(160).optional(),
  patrimony: z.string().trim().max(80).optional(),
  serial_number: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  origin_sector_id: z.number().int().positive().nullable().optional(),
  origin_name: z.string().trim().max(120).optional(),
  origin_location: z.string().trim().max(140).optional(),
  destination_sector_id: z.number().int().positive().nullable().optional(),
  destination_name: z.string().trim().max(120).optional(),
  destination_location: z.string().trim().max(140).optional(),
  department_sector_id: z.number().int().positive().nullable().optional(),
  department_name: z.string().trim().max(120).optional(),
  sector_id: z.number().int().positive().nullable().optional(),
  sector_name: z.string().trim().max(120).optional(),
  install_location: z.string().trim().max(140).optional(),
  contact_person: z.string().trim().max(120).optional(),
  received_by: z.string().trim().max(120).optional(),
  reason: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional(),
  is_permanent: z.boolean().optional(),
  out_at: isoDateTime("Data/hora da movimentação inválida.").optional(),
  scheduled_at: isoDateTime("Data/hora agendada inválida.").nullable().optional(),
  returned_at: isoDateTime("Data/hora de devolução inválida.").nullable().optional(),
  completed_at: isoDateTime("Data/hora de conclusão inválida.").nullable().optional(),
  due_at: isoDateTime("Previsão de devolução inválida.").nullable().optional(),
  status: movementStatusEnum.optional(),
  return_person: z.string().trim().max(120).optional(),
  return_destination: z.string().trim().max(140).optional(),
  cancel_reason: z.string().trim().max(500).optional(),
  event_note: z.string().trim().max(500).optional(),
  expected_version: z.number().int().positive().optional()
});

export const updateMovementSchema = z.preprocess(normalizeLegacyMovementPayload, updateMovementBaseSchema);

export const confirmMovementSchema = z.object({
  occurred_at: isoDateTime("Data/hora efetiva inválida.").optional(),
  contact_person: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
  initial_status: movementStatusEnum.optional(),
  expected_version: z.number().int().positive().optional()
});

export const completeMovementSchema = z.object({
  outcome: movementOutcomeEnum,
  completed_at: isoDateTime("Data/hora de conclusão inválida.").optional(),
  return_person: z.string().trim().max(120).optional(),
  return_destination: z.string().trim().max(140).optional(),
  note: z.string().trim().max(1000).optional(),
  cancel_reason: z.string().trim().max(500).optional(),
  expected_version: z.number().int().positive().optional(),
  followup: createMovementSchema.optional()
});

export const addMovementEventSchema = z.object({
  status: movementStatusEnum.optional(),
  title: z.string().trim().max(140).optional(),
  note: z.string().trim().max(1000).optional().default(""),
  event_at: isoDateTime("Data/hora do evento inválida.").optional(),
  expected_version: z.number().int().positive().optional()
});

export const returnMovementSchema = z.object({
  returned_at: isoDateTime("Data/hora de devolução inválida.").optional(),
  return_person: z.string().trim().max(120).optional(),
  return_destination: z.string().trim().max(140).optional(),
  notes: z.string().trim().max(1000).optional(),
  expected_version: z.number().int().positive().optional()
});
