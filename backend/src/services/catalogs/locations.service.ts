import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "../../db/connection.js";
import { writeAuditLog } from "../../security/audit.js";
import type { AuthUser } from "../../security/auth.js";
import { ConflictError, NotFoundError } from "../errors.js";
import { assertSectorExists } from "./sectors.service.js";
import type { CatalogLocationRow } from "./types.js";

export function listCatalogLocations(db: DatabaseSync, includeInactive = false): CatalogLocationRow[] {
  const where = includeInactive ? "" : "WHERE active = 1";
  return db
    .prepare(`SELECT * FROM catalog_locations ${where} ORDER BY name ASC`)
    .all() as unknown as CatalogLocationRow[];
}

export function createCatalogLocation(
  db: DatabaseSync,
  input: { name: string; sector_id?: number | null },
  actor: AuthUser,
  ipAddress: string
): CatalogLocationRow {
  const trimmed = input.name.trim();
  const dup = db.prepare("SELECT id FROM catalog_locations WHERE LOWER(name) = LOWER(?)").get(trimmed);
  if (dup) {
    throw new ConflictError("Este local já está cadastrado.");
  }
  assertSectorExists(db, input.sector_id);

  const now = new Date().toISOString();
  return withTransaction(db, () => {
    const info = db.prepare(`
      INSERT INTO catalog_locations (name, sector_id, active, created_at)
      VALUES (?, ?, 1, ?)
    `).run(trimmed, input.sector_id ?? null, now);

    const created = db
      .prepare("SELECT * FROM catalog_locations WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as unknown as CatalogLocationRow;

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "CREATE",
      entity: "catalog_location",
      entityId: created.id,
      summary: `Local cadastrado: ${created.name}`,
      after: created,
      ipAddress
    });

    return created;
  });
}

export function updateCatalogLocation(
  db: DatabaseSync,
  id: number,
  input: { name?: string; sector_id?: number | null; active?: boolean },
  actor: AuthUser,
  ipAddress: string
): CatalogLocationRow {
  const current = db.prepare("SELECT * FROM catalog_locations WHERE id = ?").get(id) as
    | CatalogLocationRow
    | undefined;
  if (!current) {
    throw new NotFoundError("Local não encontrado.");
  }

  const nextName = input.name !== undefined ? input.name.trim() : current.name;
  const dup = db
    .prepare("SELECT id FROM catalog_locations WHERE LOWER(name) = LOWER(?) AND id != ?")
    .get(nextName, id);
  if (dup) {
    throw new ConflictError("Já existe outro local com este nome.");
  }
  if (input.sector_id !== undefined) {
    assertSectorExists(db, input.sector_id);
  }

  return withTransaction(db, () => {
    db.prepare(`
      UPDATE catalog_locations SET name = ?, sector_id = ?, active = ? WHERE id = ?
    `).run(
      nextName,
      input.sector_id !== undefined ? input.sector_id : current.sector_id,
      input.active !== undefined ? (input.active ? 1 : 0) : current.active,
      id
    );

    const updated = db.prepare("SELECT * FROM catalog_locations WHERE id = ?").get(id) as unknown as CatalogLocationRow;
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "UPDATE",
      entity: "catalog_location",
      entityId: updated.id,
      summary: `Local atualizado: ${updated.name}`,
      before: current,
      after: updated,
      ipAddress
    });

    return updated;
  });
}

export function deleteCatalogLocation(
  db: DatabaseSync,
  id: number,
  actor: AuthUser,
  ipAddress: string
): void {
  const current = db.prepare("SELECT * FROM catalog_locations WHERE id = ?").get(id) as
    | CatalogLocationRow
    | undefined;
  if (!current) {
    throw new NotFoundError("Local não encontrado.");
  }

  withTransaction(db, () => {
    db.prepare("DELETE FROM catalog_locations WHERE id = ?").run(id);
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "DELETE",
      entity: "catalog_location",
      entityId: current.id,
      summary: `Local removido: ${current.name}`,
      before: current,
      ipAddress
    });
  });
}
