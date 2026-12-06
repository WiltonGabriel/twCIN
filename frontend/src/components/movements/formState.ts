import type {
  CatalogEquipment,
  MovementItem,
  MovementStatus,
  MovementType
} from "../../types";
import { ENTRY_STAGE_STATUSES } from "../../types/labels";
import { addDays, isoToLocalDate, isoToLocalTime, localDate, localTime } from "../../utils/dateInput";
import type { EquipmentSelection } from "../common/EquipmentPicker";

export interface MovementFormInitial {
  mode: "create" | "edit";
  editingItem?: MovementItem;
  initialType?: MovementType;
  initialScheduledDate?: string; // YYYY-MM-DD
  initialEquipment?: CatalogEquipment;
  parentMovement?: MovementItem;
}

export interface MovementFormState {
  movementType: MovementType;
  timing: "realizada" | "agendada";
  autoNow: boolean;
  date: string;
  time: string;
  equipment: EquipmentSelection;
  serialNumber: string;
  category: string;
  originName: string;
  originLocation: string;
  destinationName: string;
  destinationLocation: string;
  departmentName: string;
  contactPerson: string;
  reason: string;
  notes: string;
  isPermanent: boolean;
  initialStage: MovementStatus;
  hasDue: boolean;
  dueDate: string;
}

export function buildMovementFormInitialState(
  initial: MovementFormInitial | null,
  defaultSector: string,
  loanDefaultDays: number
): MovementFormState {
  if (initial?.mode === "edit" && initial.editingItem) {
    const m = initial.editingItem;
    const isSched = m.status === "agendado";
    const baseIso = isSched ? m.scheduled_at || m.out_at : m.out_at;
    return {
      movementType: m.movement_type,
      timing: isSched ? "agendada" : "realizada",
      autoNow: false,
      date: isoToLocalDate(baseIso) || localDate(),
      time: isoToLocalTime(baseIso) || localTime(),
      equipment: {
        equipment_id: m.equipment_id,
        equipment_name: m.equipment_name,
        patrimony: m.patrimony,
        category: m.category
      },
      serialNumber: m.serial_number || "",
      category: m.category || "",
      originName: m.origin_name || (m.movement_type === "saida" ? "Setor de TI" : ""),
      originLocation: m.origin_location || "",
      destinationName: m.destination_name || (m.movement_type === "entrada" ? "Setor de TI" : m.sector_name),
      destinationLocation: m.destination_location || m.install_location || "",
      departmentName: m.department_name || m.sector_name || "",
      contactPerson: m.contact_person || m.received_by || "",
      reason: m.reason || "",
      notes: m.notes || "",
      isPermanent: m.is_permanent === 1,
      initialStage: ENTRY_STAGE_STATUSES.includes(m.status) ? m.status : "recebido",
      hasDue: Boolean(m.due_at),
      dueDate: isoToLocalDate(m.due_at) || addDays(loanDefaultDays > 0 ? loanDefaultDays : 7)
    };
  }

  const now = new Date();
  const type = initial?.initialType ?? "entrada";
  const scheduled = Boolean(initial?.initialScheduledDate);
  const eq = initial?.initialEquipment;
  const parent = initial?.parentMovement;

  return {
    movementType: type,
    timing: scheduled ? "agendada" : "realizada",
    autoNow: !scheduled,
    date: initial?.initialScheduledDate || localDate(now),
    time: scheduled ? "09:00" : localTime(now),
    equipment: eq
      ? { equipment_id: eq.id, equipment_name: eq.name, patrimony: eq.patrimony || "", category: eq.category || "" }
      : parent
        ? {
            equipment_id: parent.equipment_id,
            equipment_name: parent.equipment_name,
            patrimony: parent.patrimony,
            category: parent.category
          }
        : { equipment_id: null, equipment_name: "", patrimony: "", category: "" },
    serialNumber: parent?.serial_number || "",
    category: eq?.category || parent?.category || "",
    originName: type === "saida" ? "Setor de TI" : parent?.origin_name || defaultSector,
    originLocation: "",
    destinationName: type === "entrada" ? "Setor de TI" : defaultSector,
    destinationLocation: "",
    departmentName: parent?.department_name || defaultSector,
    contactPerson: "",
    reason: "",
    notes: "",
    isPermanent: false,
    initialStage: "recebido",
    hasDue: type === "saida" && loanDefaultDays > 0,
    dueDate: loanDefaultDays > 0 ? addDays(loanDefaultDays) : ""
  };
}
