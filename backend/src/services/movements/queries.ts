import type { DatabaseSync } from "node:sqlite";
import { NotFoundError } from "../errors.js";
import type { MovementEventRow, MovementRow } from "./types.js";

export function listMovementEvents(db: DatabaseSync, movementId?: number): MovementEventRow[] {
  if (movementId !== undefined) {
    return db
      .prepare("SELECT * FROM movement_events WHERE movement_id = ? ORDER BY event_at ASC, id ASC")
      .all(movementId) as unknown as MovementEventRow[];
  }
  return db
    .prepare("SELECT * FROM movement_events ORDER BY event_at ASC, id ASC")
    .all() as unknown as MovementEventRow[];
}

export function listMovements(
  db: DatabaseSync,
  filters?: {
    status?: string;
    movementType?: string;
    includeFinished?: boolean;
    scheduledOnly?: boolean;
    sector?: string;
    sectorId?: number;
    origin?: string;
    destination?: string;
    from?: string;
    to?: string;
    search?: string;
    overdue?: boolean;
  }
): MovementRow[] {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filters?.movementType) {
    conditions.push("movement_type = ?");
    params.push(filters.movementType);
  }

  if (filters?.scheduledOnly) {
    conditions.push("status = 'agendado'");
  } else if (filters?.status) {
    conditions.push("status = ?");
    params.push(filters.status);
  } else if (!filters?.includeFinished) {
    conditions.push("status IN ('recebido', 'em_analise', 'em_manutencao', 'aguardando', 'pronto', 'em_uso', 'em_andamento')");
  }

  if (filters?.sectorId !== undefined) {
    conditions.push("(department_sector_id = ? OR origin_sector_id = ? OR destination_sector_id = ? OR sector_id = ?)");
    params.push(filters.sectorId, filters.sectorId, filters.sectorId, filters.sectorId);
  } else if (filters?.sector?.trim()) {
    const dep = filters.sector.trim();
    conditions.push(
      "(LOWER(department_name) = LOWER(?) OR LOWER(origin_name) = LOWER(?) OR LOWER(destination_name) = LOWER(?) OR LOWER(sector_name) = LOWER(?))"
    );
    params.push(dep, dep, dep, dep);
  }

  if (filters?.origin?.trim()) {
    conditions.push("LOWER(origin_name) LIKE LOWER(?)");
    params.push(`%${filters.origin.trim()}%`);
  }

  if (filters?.destination?.trim()) {
    conditions.push("LOWER(destination_name) LIKE LOWER(?)");
    params.push(`%${filters.destination.trim()}%`);
  }

  if (filters?.from?.trim()) {
    conditions.push("COALESCE(scheduled_at, out_at) >= ?");
    params.push(filters.from.trim());
  }

  if (filters?.to?.trim()) {
    conditions.push("COALESCE(scheduled_at, out_at) <= ?");
    params.push(filters.to.trim());
  }

  if (filters?.overdue) {
    conditions.push("movement_type = 'saida' AND status = 'em_uso' AND due_at IS NOT NULL AND due_at < ?");
    params.push(new Date().toISOString());
  }

  if (filters?.search?.trim()) {
    const like = `%${filters.search.trim()}%`;
    conditions.push(
      `(document_code LIKE ? OR equipment_name LIKE ? OR patrimony LIKE ? OR serial_number LIKE ?
        OR category LIKE ? OR origin_name LIKE ? OR destination_name LIKE ? OR department_name LIKE ?
        OR origin_location LIKE ? OR destination_location LIKE ? OR contact_person LIKE ?
        OR reason LIKE ? OR notes LIKE ? OR return_person LIKE ? OR registered_by_name LIKE ?)`
    );
    params.push(like, like, like, like, like, like, like, like, like, like, like, like, like, like, like);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  return db
    .prepare(`SELECT * FROM movements ${where} ORDER BY out_at DESC, id DESC`)
    .all(...params) as unknown as MovementRow[];
}

export function findMovementByIdOrUuid(db: DatabaseSync, id?: number, clientUuid?: string): MovementRow | undefined {
  if (id !== undefined) {
    return db.prepare("SELECT * FROM movements WHERE id = ?").get(id) as unknown as MovementRow | undefined;
  }
  if (clientUuid) {
    return db.prepare("SELECT * FROM movements WHERE client_uuid = ?").get(clientUuid) as unknown as MovementRow | undefined;
  }
  return undefined;
}

export function getMovementDetail(
  db: DatabaseSync,
  id: number
): { item: MovementRow; events: MovementEventRow[]; related_movements: MovementRow[] } {
  const item = findMovementByIdOrUuid(db, id);
  if (!item) {
    throw new NotFoundError("Movimentação não encontrada.");
  }
  const events = listMovementEvents(db, item.id);

  const relatedMap = new Map<number, MovementRow>();
  if (item.parent_movement_id) {
    const parent = findMovementByIdOrUuid(db, item.parent_movement_id);
    if (parent && parent.id !== item.id) relatedMap.set(parent.id, parent);
  }
  const children = db
    .prepare("SELECT * FROM movements WHERE parent_movement_id = ? AND id != ? ORDER BY out_at DESC, id DESC")
    .all(item.id, item.id) as unknown as MovementRow[];
  for (const ch of children) relatedMap.set(ch.id, ch);

  if (item.equipment_id) {
    const sameEq = db
      .prepare("SELECT * FROM movements WHERE equipment_id = ? AND id != ? ORDER BY out_at DESC, id DESC LIMIT 12")
      .all(item.equipment_id, item.id) as unknown as MovementRow[];
    for (const r of sameEq) relatedMap.set(r.id, r);
  } else if (item.patrimony.trim()) {
    const samePat = db
      .prepare("SELECT * FROM movements WHERE LOWER(patrimony) = LOWER(?) AND id != ? ORDER BY out_at DESC, id DESC LIMIT 12")
      .all(item.patrimony.trim(), item.id) as unknown as MovementRow[];
    for (const r of samePat) relatedMap.set(r.id, r);
  }

  return {
    item,
    events,
    related_movements: Array.from(relatedMap.values()).sort((a, b) => b.out_at.localeCompare(a.out_at))
  };
}
