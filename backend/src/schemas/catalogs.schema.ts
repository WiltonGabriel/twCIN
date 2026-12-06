import { z } from "zod";
import { isoDateTime } from "./common.js";

export const equipmentOwnershipEnum = z.enum(["proprio_ti", "estoque", "terceiro"]);
export const equipmentConditionEnum = z.enum([
  "disponivel",
  "em_uso",
  "manutencao",
  "avaliacao",
  "emprestado",
  "descartado",
  "devolvido_dono"
]);

export const returnToOwnerSchema = z.object({
  returned_at: isoDateTime("Data/hora inválida.").optional(),
  received_by: z.string().trim().min(1, "Informe quem recebeu o equipamento.").max(120),
  notes: z.string().trim().max(1000).optional(),
  expected_version: z.number().int().positive().optional()
});

export const createEquipmentSchema = z.object({
  client_uuid: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Informe o nome do equipamento.").max(160),
  patrimony: z.string().trim().max(80).optional().default(""),
  category_id: z.number().int().positive().nullable().optional(),
  category: z.string().trim().max(80).optional().default(""),
  ownership_type: equipmentOwnershipEnum.optional().default("proprio_ti"),
  condition_status: equipmentConditionEnum.optional().default("disponivel"),
  origin_sector_id: z.number().int().positive().nullable().optional(),
  origin: z.string().trim().max(140).optional().default(""),
  received_from: z.string().trim().max(120).optional().default(""),
  received_at: isoDateTime("Data/hora de recebimento inválida.").optional(),
  reason: z.string().trim().max(500).optional().default(""),
  notes: z.string().trim().max(1000).optional().default("")
});

export const updateEquipmentSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  patrimony: z.string().trim().max(80).optional(),
  category_id: z.number().int().positive().nullable().optional(),
  category: z.string().trim().max(80).optional(),
  ownership_type: equipmentOwnershipEnum.optional(),
  condition_status: equipmentConditionEnum.optional(),
  origin_sector_id: z.number().int().positive().nullable().optional(),
  origin: z.string().trim().max(140).optional(),
  received_from: z.string().trim().max(120).optional(),
  received_at: isoDateTime("Data/hora de recebimento inválida.").optional(),
  reason: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
  active: z.boolean().optional(),
  expected_version: z.number().int().positive().optional()
});

const namedCatalogCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  is_default: z.boolean().optional().default(false)
});

const namedCatalogUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  is_default: z.boolean().optional(),
  active: z.boolean().optional()
});

export const createSectorSchema = namedCatalogCreateSchema;
export const updateSectorSchema = namedCatalogUpdateSchema;
export const createCategorySchema = namedCatalogCreateSchema;
export const updateCategorySchema = namedCatalogUpdateSchema;

export const createLocationSchema = z.object({
  name: z.string().trim().min(1).max(140),
  sector_id: z.number().int().positive().nullable().optional()
});

export const updateLocationSchema = z.object({
  name: z.string().trim().min(1).max(140).optional(),
  sector_id: z.number().int().positive().nullable().optional(),
  active: z.boolean().optional()
});
