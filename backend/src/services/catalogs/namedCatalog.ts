import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "../../db/connection.js";
import { writeAuditLog } from "../../security/audit.js";
import type { AuthUser } from "../../security/auth.js";
import { ConflictError, NotFoundError } from "../errors.js";
import type { CatalogNamedRow } from "./types.js";

export interface NamedCatalogSpec {
  table: "catalog_sectors" | "catalog_categories";
  entity: "catalog_sector" | "catalog_category";
  label: string;
  alreadyExistsError: string;
  notFoundError: string;
  duplicateRenameError: string;
  onSyncEquipmentLinks?: (db: DatabaseSync, id: number, name: string) => void;
}

export function listNamedCatalog(
  db: DatabaseSync,
  spec: NamedCatalogSpec,
  includeInactive = false
): CatalogNamedRow[] {
  const where = includeInactive ? "" : "WHERE active = 1";
  return db
    .prepare(`SELECT * FROM ${spec.table} ${where} ORDER BY is_default DESC, name ASC`)
    .all() as unknown as CatalogNamedRow[];
}

export function createNamedCatalog(
  db: DatabaseSync,
  spec: NamedCatalogSpec,
  input: { name: string; is_default?: boolean },
  actor: AuthUser,
  ipAddress: string
): CatalogNamedRow {
  const trimmed = input.name.trim();
  const dup = db.prepare(`SELECT id FROM ${spec.table} WHERE LOWER(name) = LOWER(?)`).get(trimmed);
  if (dup) {
    throw new ConflictError(spec.alreadyExistsError);
  }

  const now = new Date().toISOString();
  return withTransaction(db, () => {
    if (input.is_default) {
      db.prepare(`UPDATE ${spec.table} SET is_default = 0, updated_at = ?`).run(now);
    }

    const info = db
      .prepare(`INSERT INTO ${spec.table} (name, is_default, active, created_at, updated_at) VALUES (?, ?, 1, ?, ?)`)
      .run(trimmed, input.is_default ? 1 : 0, now, now);

    const createdId = Number(info.lastInsertRowid);
    spec.onSyncEquipmentLinks?.(db, createdId, trimmed);

    const created = db.prepare(`SELECT * FROM ${spec.table} WHERE id = ?`).get(createdId) as unknown as CatalogNamedRow;

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "CREATE",
      entity: spec.entity,
      entityId: created.id,
      summary: `${spec.label} cadastrad${spec.label === "Categoria" ? "a" : "o"}: ${created.name}`,
      after: created,
      ipAddress
    });

    return created;
  });
}

export function updateNamedCatalog(
  db: DatabaseSync,
  spec: NamedCatalogSpec,
  id: number,
  input: { name?: string; is_default?: boolean; active?: boolean },
  actor: AuthUser,
  ipAddress: string
): CatalogNamedRow {
  const current = db.prepare(`SELECT * FROM ${spec.table} WHERE id = ?`).get(id) as CatalogNamedRow | undefined;
  if (!current) {
    throw new NotFoundError(spec.notFoundError);
  }

  const nextName = input.name !== undefined ? input.name.trim() : current.name;
  const dup = db
    .prepare(`SELECT id FROM ${spec.table} WHERE LOWER(name) = LOWER(?) AND id != ?`)
    .get(nextName, id);
  if (dup) {
    throw new ConflictError(spec.duplicateRenameError);
  }

  const now = new Date().toISOString();
  return withTransaction(db, () => {
    if (input.is_default === true) {
      db.prepare(`UPDATE ${spec.table} SET is_default = 0, updated_at = ?`).run(now);
    }

    db.prepare(`
      UPDATE ${spec.table} SET name = ?, is_default = ?, active = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextName,
      input.is_default !== undefined ? (input.is_default ? 1 : 0) : current.is_default,
      input.active !== undefined ? (input.active ? 1 : 0) : current.active,
      now,
      id
    );

    spec.onSyncEquipmentLinks?.(db, id, nextName);

    const updated = db.prepare(`SELECT * FROM ${spec.table} WHERE id = ?`).get(id) as unknown as CatalogNamedRow;
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "UPDATE",
      entity: spec.entity,
      entityId: updated.id,
      summary: `${spec.label} atualizad${spec.label === "Categoria" ? "a" : "o"}: ${updated.name}`,
      before: current,
      after: updated,
      ipAddress
    });

    return updated;
  });
}

export function deleteNamedCatalog(
  db: DatabaseSync,
  spec: NamedCatalogSpec,
  id: number,
  actor: AuthUser,
  ipAddress: string
): void {
  const current = db.prepare(`SELECT * FROM ${spec.table} WHERE id = ?`).get(id) as CatalogNamedRow | undefined;
  if (!current) {
    throw new NotFoundError(spec.notFoundError);
  }

  withTransaction(db, () => {
    db.prepare(`DELETE FROM ${spec.table} WHERE id = ?`).run(id);

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "DELETE",
      entity: spec.entity,
      entityId: current.id,
      summary: `${spec.label} removid${spec.label === "Categoria" ? "a" : "o"}: ${current.name}`,
      before: current,
      ipAddress
    });
  });
}
