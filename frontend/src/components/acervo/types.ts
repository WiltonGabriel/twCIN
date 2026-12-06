import type { CatalogEquipment, EquipmentCondition, EquipmentOwnership } from "../../types";
import { isoToLocalDate, isoToLocalTime, localDate, localTime } from "../../utils/dateInput";

export interface EquipmentFormState {
  name: string;
  patrimony: string;
  category_id: number | null;
  category: string;
  ownership_type: EquipmentOwnership;
  condition_status: EquipmentCondition;
  origin_sector_id: number | null;
  origin: string;
  received_from: string;
  reason: string;
  notes: string;
  autoNow: boolean;
  receivedDate: string;
  receivedTime: string;
}

export function emptyEqForm(): EquipmentFormState {
  const now = new Date();
  return {
    name: "",
    patrimony: "",
    category_id: null,
    category: "",
    ownership_type: "proprio_ti",
    condition_status: "disponivel",
    origin_sector_id: null,
    origin: "",
    received_from: "",
    reason: "",
    notes: "",
    autoNow: true,
    receivedDate: localDate(now),
    receivedTime: localTime(now)
  };
}

export function formFromEq(eq: CatalogEquipment): EquipmentFormState {
  const rec = eq.received_at || eq.created_at;
  return {
    name: eq.name,
    patrimony: eq.patrimony || "",
    category_id: eq.category_id ?? null,
    category: eq.category,
    ownership_type: eq.ownership_type,
    condition_status: eq.condition_status,
    origin_sector_id: eq.origin_sector_id ?? null,
    origin: eq.origin,
    received_from: eq.received_from,
    reason: eq.reason,
    notes: eq.notes,
    autoNow: false,
    receivedDate: isoToLocalDate(rec),
    receivedTime: isoToLocalTime(rec)
  };
}
