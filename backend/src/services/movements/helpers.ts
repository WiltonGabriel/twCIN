import type { DatabaseSync } from "node:sqlite";
import type { AuthUser } from "../../security/auth.js";
import { findEquipmentByIdOrUuid } from "../catalogs/index.js";
import { BLOCKED_CONDITIONS, findOpenMovement } from "../equipmentState.js";
import { BadRequestError, ConflictError } from "../errors.js";
import { getPublicSettings } from "../settings.service.js";
import {
  ALLOWED_STATUSES,
  CLOSED_STATUSES,
  type MovementEventRow,
  type MovementStatus,
  type MovementType
} from "./types.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export function resolveEquipmentRef(
  db: DatabaseSync,
  equipmentId: number | null | undefined,
  equipmentClientUuid: string | null | undefined
):
  | {
      id: number;
      name: string;
      patrimony: string | null;
      category: string;
      active: number;
      condition_status: string;
      ownership_type: string;
    }
  | null
  | undefined {
  if (equipmentId === undefined && equipmentClientUuid === undefined) return undefined;
  if (equipmentId === null && !equipmentClientUuid) return null;
  const found = findEquipmentByIdOrUuid(db, equipmentId ?? undefined, equipmentClientUuid ?? undefined);
  if (!found) {
    throw new BadRequestError("Equipamento informado não existe.");
  }
  return found;
}

function assertSectorExists(db: DatabaseSync, sectorId: number | null | undefined): string | null {
  if (sectorId === null || sectorId === undefined) return null;
  const row = db.prepare("SELECT id, name FROM catalog_sectors WHERE id = ?").get(sectorId) as
    | { id: number; name: string }
    | undefined;
  if (!row) {
    throw new BadRequestError("Setor informado não existe.");
  }
  return row.name;
}

export function resolveSectorPair(
  db: DatabaseSync,
  sectorId: number | null | undefined,
  name: string | undefined
): { sectorId: number | null; name: string } {
  const trimmed = (name ?? "").trim();
  if (sectorId !== undefined && sectorId !== null) {
    const dbName = assertSectorExists(db, sectorId)!;
    return { sectorId, name: trimmed || dbName };
  }
  if (trimmed) {
    const byName = db
      .prepare("SELECT id, name FROM catalog_sectors WHERE LOWER(name) = LOWER(?)")
      .get(trimmed) as { id: number; name: string } | undefined;
    if (byName) {
      return { sectorId: byName.id, name: byName.name };
    }
  }
  return { sectorId: null, name: trimmed };
}

export function assertOutboundEquipmentAvailable(
  db: DatabaseSync,
  equipment: { id: number; name: string; active: number; condition_status: string } | null | undefined,
  ignoreMovementId?: number
): void {
  if (!equipment) return;
  const blockedReason = BLOCKED_CONDITIONS[equipment.condition_status];
  if (blockedReason) {
    throw new BadRequestError(`O equipamento ${equipment.name} ${blockedReason} e não pode ser movimentado.`);
  }
  if (equipment.active !== 1) {
    throw new BadRequestError(`O equipamento ${equipment.name} está inativo e não pode ser movimentado.`);
  }
  const open = findOpenMovement(db, equipment.id, ignoreMovementId);
  if (open) {
    throw new ConflictError(
      `O equipamento ${equipment.name} já está fora na movimentação ${open.document_code}. Registre a devolução antes.`
    );
  }
}

export function assertDueAfterOut(outAt: string, dueAt: string | null): void {
  if (!dueAt) return;
  if (new Date(dueAt).getTime() < new Date(outAt).getTime()) {
    throw new BadRequestError("A previsão de devolução não pode ser anterior à data da movimentação.");
  }
}

export function assertCompletedAfterOut(outAt: string, completedAt: string | null): void {
  if (!completedAt) return;
  if (new Date(completedAt).getTime() < new Date(outAt).getTime()) {
    throw new BadRequestError("A data de conclusão/devolução não pode ser anterior à data da movimentação.");
  }
}

export function defaultDueAt(db: DatabaseSync, outAt: string): string | null {
  const days = getPublicSettings(db).loan_default_days;
  if (days <= 0) return null;
  return new Date(new Date(outAt).getTime() + days * DAY_MS).toISOString();
}

export function generateNextDocumentCode(db: DatabaseSync): string {
  const seqRow = db
    .prepare("SELECT value FROM app_settings WHERE key = 'movement_code_seq'")
    .get() as { value: string } | undefined;

  let currentMax = seqRow ? Number(seqRow.value) : 0;
  if (!Number.isFinite(currentMax) || currentMax <= 0) {
    const row = db.prepare("SELECT COALESCE(MAX(id), 0) AS max_id FROM movements").get() as { max_id: number };
    const seqTableRow = db
      .prepare("SELECT seq FROM sqlite_sequence WHERE name = 'movements'")
      .get() as { seq: number } | undefined;
    const codeRows = db
      .prepare("SELECT document_code FROM movements WHERE document_code LIKE 'MOV-%'")
      .all() as Array<{ document_code: string }>;
    let maxCodeNum = 0;
    for (const r of codeRows) {
      const n = Number(r.document_code.replace(/^MOV-/, ""));
      if (Number.isFinite(n) && n > maxCodeNum) maxCodeNum = n;
    }
    currentMax = Math.max(row.max_id, seqTableRow?.seq ?? 0, maxCodeNum);
  }

  const nextNumber = currentMax + 1;
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ('movement_code_seq', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(String(nextNumber), new Date().toISOString());

  return `MOV-${String(nextNumber).padStart(4, "0")}`;
}

export function insertMovementEvent(
  db: DatabaseSync,
  params: {
    movementId: number;
    eventType: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    title: string;
    note?: string;
    eventAt: string;
    actor: AuthUser;
  }
): MovementEventRow {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO movement_events (
         movement_id, event_type, from_status, to_status, title, note, event_at, actor_id, actor_name, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      params.movementId,
      params.eventType,
      params.fromStatus ?? null,
      params.toStatus ?? null,
      params.title,
      (params.note ?? "").trim(),
      params.eventAt,
      params.actor.id,
      params.actor.full_name,
      now
    );

  return db
    .prepare("SELECT * FROM movement_events WHERE id = ?")
    .get(Number(info.lastInsertRowid)) as unknown as MovementEventRow;
}

export function defaultInitialStatus(movementType: MovementType, requested?: MovementStatus): MovementStatus {
  if (requested === "agendado") return "agendado";
  if (requested && ALLOWED_STATUSES[movementType].includes(requested) && !CLOSED_STATUSES.includes(requested)) {
    return requested;
  }
  if (movementType === "entrada") return "recebido";
  if (movementType === "saida") return "em_uso";
  return requested === "em_andamento" ? "em_andamento" : "concluido";
}

export function defaultCreationTitle(movementType: MovementType, status: MovementStatus, isPermanent: boolean): string {
  if (status === "agendado") return "Movimentação agendada";
  if (movementType === "entrada") return "Entrada no TI registrada";
  if (movementType === "saida") return isPermanent ? "Instalação / entrega permanente registrada" : "Saída do TI registrada";
  return status === "concluido" ? "Transferência registrada e concluída" : "Transferência iniciada";
}

export function buildLocationsAndDepartment(
  db: DatabaseSync,
  movementType: MovementType,
  input: {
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
  }
) {
  const legacySector = resolveSectorPair(db, input.sector_id, input.sector_name);

  let origin = resolveSectorPair(db, input.origin_sector_id, input.origin_name);
  let destination = resolveSectorPair(db, input.destination_sector_id, input.destination_name);
  let department = resolveSectorPair(db, input.department_sector_id, input.department_name);

  if (movementType === "entrada") {
    if (!origin.name && legacySector.name) origin = legacySector;
    if (!origin.name && department.name) origin = department;
    if (!origin.name) origin = { sectorId: null, name: "Não informado" };
    if (!destination.name) destination = { sectorId: null, name: "Setor de TI" };
    if (!department.name) department = origin;
  } else if (movementType === "saida") {
    if (!origin.name) origin = { sectorId: null, name: "Setor de TI" };
    if (!destination.name && legacySector.name) destination = legacySector;
    if (!destination.name && department.name) destination = department;
    if (!destination.name) destination = { sectorId: null, name: "Não informado" };
    if (!department.name) department = destination;
  } else {
    if (!origin.name) origin = { sectorId: null, name: "Não informado" };
    if (!destination.name && legacySector.name) destination = legacySector;
    if (!destination.name) destination = { sectorId: null, name: "Não informado" };
    if (!department.name) department = destination.name !== "Não informado" ? destination : origin;
  }

  const originLocation = (input.origin_location ?? "").trim();
  const destinationLocation = (input.destination_location ?? input.install_location ?? "").trim();

  return {
    originSectorId: origin.sectorId,
    originName: origin.name,
    originLocation,
    destinationSectorId: destination.sectorId,
    destinationName: destination.name,
    destinationLocation,
    departmentSectorId: department.sectorId,
    departmentName: department.name,
    legacySectorId: department.sectorId ?? legacySector.sectorId,
    legacySectorName: department.name,
    legacyInstallLocation: destinationLocation || originLocation
  };
}
