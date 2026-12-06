export type MovementType = "entrada" | "saida" | "transferencia";
export type MovementStatus =
  | "agendado"
  | "recebido"
  | "em_analise"
  | "em_manutencao"
  | "aguardando"
  | "pronto"
  | "em_uso"
  | "em_andamento"
  | "devolvido"
  | "encaminhado"
  | "concluido"
  | "cancelado";

export type MovementOutcome = "devolvido" | "encaminhado" | "concluido" | "cancelado";

export interface MovementRow {
  id: number;
  client_uuid: string;
  document_code: string;
  movement_type: MovementType;
  equipment_id: number | null;
  equipment_name: string;
  patrimony: string;
  category: string;
  serial_number: string;
  origin_sector_id: number | null;
  origin_name: string;
  origin_location: string;
  destination_sector_id: number | null;
  destination_name: string;
  destination_location: string;
  department_sector_id: number | null;
  department_name: string;
  sector_id: number | null;
  sector_name: string;
  install_location: string;
  contact_person: string;
  received_by: string;
  reason: string;
  notes: string;
  status: MovementStatus;
  is_permanent: number;
  version: number;
  out_at: string;
  due_at: string | null;
  scheduled_at: string | null;
  returned_at: string | null;
  completed_at: string | null;
  return_person: string;
  return_destination: string;
  parent_movement_id: number | null;
  cancelled_at: string | null;
  cancel_reason: string;
  registered_by_id: number | null;
  registered_by_name: string;
  returned_to_id: number | null;
  returned_to_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface MovementEventRow {
  id: number;
  movement_id: number;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  title: string;
  note: string;
  event_at: string;
  actor_id: number | null;
  actor_name: string;
  created_at: string;
}

export interface CreateMovementInput {
  client_uuid?: string;
  movement_type?: MovementType;
  equipment_id?: number | null;
  equipment_client_uuid?: string | null;
  equipment_name: string;
  patrimony?: string;
  serial_number?: string;
  category?: string;
  origin_sector_id?: number | null;
  origin_name?: string;
  origin_location?: string;
  destination_sector_id?: number | null;
  destination_name?: string;
  destination_location?: string;
  department_sector_id?: number | null;
  department_name?: string;
  sector_id?: number | null;
  sector_name?: string;
  install_location?: string;
  contact_person?: string;
  received_by?: string;
  reason?: string;
  notes?: string;
  is_permanent?: boolean;
  status?: MovementStatus;
  out_at?: string;
  scheduled_at?: string | null;
  due_at?: string | null;
  parent_movement_id?: number | null;
}

export interface UpdateMovementInput {
  movement_type?: MovementType;
  equipment_id?: number | null;
  equipment_client_uuid?: string | null;
  equipment_name?: string;
  patrimony?: string;
  serial_number?: string;
  category?: string;
  origin_sector_id?: number | null;
  origin_name?: string;
  origin_location?: string;
  destination_sector_id?: number | null;
  destination_name?: string;
  destination_location?: string;
  department_sector_id?: number | null;
  department_name?: string;
  sector_id?: number | null;
  sector_name?: string;
  install_location?: string;
  contact_person?: string;
  received_by?: string;
  reason?: string;
  notes?: string;
  is_permanent?: boolean;
  out_at?: string;
  scheduled_at?: string | null;
  due_at?: string | null;
  returned_at?: string | null;
  completed_at?: string | null;
  status?: MovementStatus;
  return_person?: string;
  return_destination?: string;
  cancel_reason?: string;
  event_note?: string;
  expected_version?: number;
}

export interface ConfirmMovementInput {
  occurred_at?: string;
  contact_person?: string;
  note?: string;
  initial_status?: MovementStatus;
  expected_version?: number;
}

export interface CompleteMovementInput {
  outcome: MovementOutcome;
  completed_at?: string;
  return_person?: string;
  return_destination?: string;
  note?: string;
  cancel_reason?: string;
  expected_version?: number;
  followup?: CreateMovementInput;
}

export interface AddMovementEventInput {
  status?: MovementStatus;
  title?: string;
  note?: string;
  event_at?: string;
  expected_version?: number;
}

export const ENTRY_ACTIVE_STATUSES: MovementStatus[] = [
  "recebido",
  "em_analise",
  "em_manutencao",
  "aguardando",
  "pronto"
];

export const CLOSED_STATUSES: MovementStatus[] = ["devolvido", "encaminhado", "concluido", "cancelado"];

export const STATUS_LABELS_PT: Record<MovementStatus, string> = {
  agendado: "Agendado",
  recebido: "Recebido no TI",
  em_analise: "Em análise",
  em_manutencao: "Em manutenção",
  aguardando: "Aguardando providência",
  pronto: "Pronto para entrega",
  em_uso: "Com o setor",
  em_andamento: "Em andamento",
  devolvido: "Devolvido",
  encaminhado: "Encaminhado",
  concluido: "Concluído",
  cancelado: "Cancelado"
};

export const ALLOWED_STATUSES: Record<MovementType, MovementStatus[]> = {
  entrada: ["agendado", ...ENTRY_ACTIVE_STATUSES, ...CLOSED_STATUSES],
  saida: ["agendado", "em_uso", "devolvido", "encaminhado", "concluido", "cancelado"],
  transferencia: ["agendado", "em_andamento", "concluido", "encaminhado", "cancelado"]
};
