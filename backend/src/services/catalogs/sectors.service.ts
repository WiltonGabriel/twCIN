import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "../../db/connection.js";
import { writeAuditLog } from "../../security/audit.js";
import type { AuthUser } from "../../security/auth.js";
import { BadRequestError, ConflictError, NotFoundError } from "../errors.js";
import type { CatalogSectorRow } from "./types.js";

export function assertSectorExists(db: DatabaseSync, sectorId: number | null | undefined): void {
  if (sectorId === null || sectorId === undefined) return;
  if (!db.prepare("SELECT id FROM catalog_sectors WHERE id = ?").get(sectorId)) {
    throw new BadRequestError("Setor informado não existe.");
  }
}

export function listCatalogSectors(db: DatabaseSync, includeInactive = false): CatalogSectorRow[] {
  const where = includeInactive ? "" : "WHERE active = 1";
  return db
    .prepare(`SELECT * FROM catalog_sectors ${where} ORDER BY is_default DESC, name ASC`)
    .all() as unknown as CatalogSectorRow[];
}

export function createCatalogSector(
  db: DatabaseSync,
  input: { name: string; is_default?: boolean },
  actor: AuthUser,
  ipAddress: string
): CatalogSectorRow {
  const trimmed = input.name.trim();
  const dup = db.prepare("SELECT id FROM catalog_sectors WHERE LOWER(name) = LOWER(?)").get(trimmed);
  if (dup) {
    throw new ConflictError("Este setor já está cadastrado.");
  }

  const now = new Date().toISOString();
  return withTransaction(db, () => {
    if (input.is_default) {
      db.prepare("UPDATE catalog_sectors SET is_default = 0, updated_at = ?").run(now);
    }

    const info = db.prepare(`
      INSERT INTO catalog_sectors (name, is_default, active, created_at, updated_at)
      VALUES (?, ?, 1, ?, ?)
    `).run(trimmed, input.is_default ? 1 : 0, now, now);

    const created = db
      .prepare("SELECT * FROM catalog_sectors WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as unknown as CatalogSectorRow;

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "CREATE",
      entity: "catalog_sector",
      entityId: created.id,
      summary: `Setor cadastrado: ${created.name}`,
      after: created,
      ipAddress
    });

    return created;
  });
}

export function updateCatalogSector(
  db: DatabaseSync,
  id: number,
  input: { name?: string; is_default?: boolean; active?: boolean },
  actor: AuthUser,
  ipAddress: string
): CatalogSectorRow {
  const current = db.prepare("SELECT * FROM catalog_sectors WHERE id = ?").get(id) as CatalogSectorRow | undefined;
  if (!current) {
    throw new NotFoundError("Setor não encontrado.");
  }

  const nextName = input.name !== undefined ? input.name.trim() : current.name;
  const dup = db
    .prepare("SELECT id FROM catalog_sectors WHERE LOWER(name) = LOWER(?) AND id != ?")
    .get(nextName, id);
  if (dup) {
    throw new ConflictError("Já existe outro setor com este nome.");
  }

  const now = new Date().toISOString();
  return withTransaction(db, () => {
    if (input.is_default === true) {
      db.prepare("UPDATE catalog_sectors SET is_default = 0, updated_at = ?").run(now);
    }

    db.prepare(`
      UPDATE catalog_sectors SET name = ?, is_default = ?, active = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextName,
      input.is_default !== undefined ? (input.is_default ? 1 : 0) : current.is_default,
      input.active !== undefined ? (input.active ? 1 : 0) : current.active,
      now,
      id
    );

    const updated = db.prepare("SELECT * FROM catalog_sectors WHERE id = ?").get(id) as unknown as CatalogSectorRow;
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "UPDATE",
      entity: "catalog_sector",
      entityId: updated.id,
      summary: `Setor atualizado: ${updated.name}`,
      before: current,
      after: updated,
      ipAddress
    });

    return updated;
  });
}
