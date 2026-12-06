import type {
  AuthUser,
  EquipmentCondition,
  EquipmentOwnership,
  MovementEventItem,
  MovementItem,
  MovementOutcome,
  MovementStatus,
  MovementType
} from "../../types";
import type { SyncQueueEntry } from "../../offline/db";

export interface CreateMovementPayload {
  movement_type: MovementType;
  equipment_id?: number | null;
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
  contact_person?: string;
  reason?: string;
  notes?: string;
  is_permanent?: boolean;
  status?: MovementStatus;
  out_at?: string;
  scheduled_at?: string | null;
  due_at?: string | null;
  parent_movement_id?: number | null;
}

export type UpdateMovementPayload = Partial<CreateMovementPayload> & {
  returned_at?: string | null;
  completed_at?: string | null;
  return_person?: string;
  return_destination?: string;
  cancel_reason?: string;
  event_note?: string;
};

export interface ConfirmMovementPayload {
  occurred_at?: string;
  contact_person?: string;
  note?: string;
  initial_status?: MovementStatus;
}

export interface CompleteMovementPayload {
  outcome: MovementOutcome;
  completed_at?: string;
  return_person?: string;
  return_destination?: string;
  note?: string;
  cancel_reason?: string;
  followup?: CreateMovementPayload;
}

export interface AddMovementEventPayload {
  status?: MovementStatus;
  title?: string;
  note?: string;
  event_at?: string;
}

export interface CreateEquipmentPayload {
  name: string;
  patrimony?: string;
  category?: string;
  ownership_type: EquipmentOwnership;
  condition_status: EquipmentCondition;
  origin_sector_id?: number | null;
  origin?: string;
  received_from?: string;
  received_at?: string;
  reason?: string;
  notes?: string;
}

export type UpdateEquipmentPayload = Partial<CreateEquipmentPayload & { active: boolean }>;

export interface ReturnEquipmentPayload {
  received_by: string;
  returned_at?: string;
  notes?: string;
}

export type QueueMutationFn = (
  entry: Omit<SyncQueueEntry, "id" | "op_id" | "created_at" | "user_id">
) => Promise<void>;

export interface SyncActionContext {
  user: AuthUser | null;
  syncNow: (options?: { manual?: boolean }) => Promise<void>;
  queueMutation: QueueMutationFn;
}

export type OptimisticMovementEvent = MovementEventItem;
export type OptimisticMovement = MovementItem;
