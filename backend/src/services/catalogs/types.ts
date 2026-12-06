export type EquipmentOwnership = "proprio_ti" | "estoque" | "terceiro";
export type EquipmentCondition =
  | "disponivel"
  | "em_uso"
  | "manutencao"
  | "avaliacao"
  | "emprestado"
  | "descartado"
  | "devolvido_dono";

export interface CatalogEquipmentRow {
  id: number;
  client_uuid: string;
  name: string;
  patrimony: string | null;
  category: string;
  ownership_type: EquipmentOwnership;
  condition_status: EquipmentCondition;
  origin_sector_id: number | null;
  origin: string;
  received_from: string;
  received_at: string | null;
  reason: string;
  notes: string;
  active: number;
  version: number;
  created_by_id: number | null;
  created_by_name: string;
  updated_by_id: number | null;
  updated_by_name: string;
  owner_returned_at: string | null;
  owner_received_by: string;
  owner_returned_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface CatalogSectorRow {
  id: number;
  name: string;
  is_default: number;
  active: number;
  created_at: string;
  updated_at: string;
}

export interface CatalogLocationRow {
  id: number;
  name: string;
  sector_id: number | null;
  active: number;
  created_at: string;
}

export interface SuggestionsPayload {
  equipments: Array<{ id: number | null; name: string; patrimony: string; category?: string }>;
  sectors: Array<{ id: number | null; name: string; is_default: boolean }>;
  locations: string[];
  people: string[];
  categories: string[];
  reasons: string[];
}
