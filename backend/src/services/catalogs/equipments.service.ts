import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "../../db/connection.js";
import { writeAuditLog } from "../../security/audit.js";
import type { AuthUser } from "../../security/auth.js";
import { findOpenMovement } from "../equipmentState.js";
import { BadRequestError, ConflictError, NotFoundError } from "../errors.js";
import type { CatalogEquipmentRow, EquipmentCondition, EquipmentOwnership } from "./types.js";

function resolveOriginFields(
  db: DatabaseSync,
  originSectorId: number | null | undefined,
  originText: string | undefined,
  fallbackSectorId: number | null,
  fallbackOrigin: string
): { originSectorId: number | null; origin: string } {
  if (originSectorId !== undefined) {
    if (originSectorId === null) {
      return {
        originSectorId: null,
        origin: originText !== undefined ? originText.trim() : fallbackOrigin
      };
    }
    const sector = db.prepare("SELECT id, name FROM catalog_sectors WHERE id = ?").get(originSectorId) as
      | { id: number; name: string }
      | undefined;
    if (!sector) {
      throw new BadRequestError("Setor informado não existe.");
    }
    const trimmed = originText !== undefined ? originText.trim() : "";
    return { originSectorId: sector.id, origin: trimmed || sector.name };
  }
  return {
    originSectorId: fallbackSectorId,
    origin: originText !== undefined ? originText.trim() : fallbackOrigin
  };
}

function resolveCategoryFields(
  db: DatabaseSync,
  categoryId: number | null | undefined,
  categoryText: string | undefined,
  fallbackId: number | null,
  fallbackName: string
): { categoryId: number | null; category: string } {
  if (categoryId !== undefined && categoryId !== null) {
    const row = db
      .prepare("SELECT id, name FROM catalog_categories WHERE id = ?")
      .get(categoryId) as { id: number; name: string } | undefined;
    if (!row) {
      throw new BadRequestError("Categoria informada não existe.");
    }
    return { categoryId: row.id, category: row.name };
  }
  if (categoryText !== undefined) {
    const trimmed = categoryText.trim();
    if (!trimmed) {
      return { categoryId: null, category: "" };
    }
    const matched = db
      .prepare("SELECT id, name FROM catalog_categories WHERE LOWER(name) = LOWER(?)")
      .get(trimmed) as { id: number; name: string } | undefined;
    if (matched) {
      return { categoryId: matched.id, category: matched.name };
    }
    return { categoryId: null, category: trimmed };
  }
  return { categoryId: fallbackId, category: fallbackName };
}
export function listCatalogEquipments(db: DatabaseSync, includeInactive = false): CatalogEquipmentRow[] {
  const where = includeInactive ? "" : "WHERE active = 1";
  return db
    .prepare(`SELECT * FROM catalog_equipments ${where} ORDER BY updated_at DESC, name ASC`)
    .all() as unknown as CatalogEquipmentRow[];
}

export function findEquipmentByIdOrUuid(
  db: DatabaseSync,
  id?: number,
  clientUuid?: string
): CatalogEquipmentRow | undefined {
  if (id !== undefined) {
    return db.prepare("SELECT * FROM catalog_equipments WHERE id = ?").get(id) as unknown as
      | CatalogEquipmentRow
      | undefined;
  }
  if (clientUuid) {
    return db
      .prepare("SELECT * FROM catalog_equipments WHERE client_uuid = ?")
      .get(clientUuid) as unknown as CatalogEquipmentRow | undefined;
  }
  return undefined;
}

export function createCatalogEquipment(
  db: DatabaseSync,
  input: {
    client_uuid?: string;
    name: string;
    patrimony?: string;
    category_id?: number | null;
    category?: string;
    ownership_type?: EquipmentOwnership;
    condition_status?: EquipmentCondition;
    origin_sector_id?: number | null;
    origin?: string;
    received_from?: string;
    received_at?: string;
    reason?: string;
    notes?: string;
  },
  actor: AuthUser,
  ipAddress: string
): CatalogEquipmentRow {
  const clientUuid = input.client_uuid || crypto.randomUUID();
  const existingUuid = findEquipmentByIdOrUuid(db, undefined, clientUuid);
  if (existingUuid) {
    return existingUuid;
  }

  const now = new Date().toISOString();
  const receivedAt = input.received_at || now;
  const pat = input.patrimony?.trim() || null;

  if (input.condition_status === "emprestado" || input.condition_status === "devolvido_dono") {
    throw new BadRequestError("Essa situação é definida por uma movimentação ou pela devolução ao dono.");
  }

  const resolvedOrigin = resolveOriginFields(db, input.origin_sector_id, input.origin, null, "");
  const resolvedCategory = resolveCategoryFields(db, input.category_id, input.category, null, "");

  if (pat) {
    const dup = db.prepare("SELECT id FROM catalog_equipments WHERE LOWER(patrimony) = LOWER(?)").get(pat);
    if (dup) {
      throw new ConflictError("Já existe um equipamento cadastrado com este patrimônio.");
    }
  }

  return withTransaction(db, () => {
    const info = db.prepare(`
      INSERT INTO catalog_equipments (
        client_uuid, name, patrimony, category_id, category, ownership_type, condition_status,
        origin_sector_id, origin, received_from, received_at, reason, notes, active, version,
        created_by_id, created_by_name, updated_by_id, updated_by_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?)
    `).run(
      clientUuid,
      input.name.trim(),
      pat,
      resolvedCategory.categoryId,
      resolvedCategory.category,
      input.ownership_type || "proprio_ti",
      input.condition_status || "disponivel",
      resolvedOrigin.originSectorId,
      resolvedOrigin.origin,
      input.received_from?.trim() || "",
      receivedAt,
      input.reason?.trim() || "",
      input.notes?.trim() || "",
      actor.id,
      actor.full_name,
      actor.id,
      actor.full_name,
      now,
      now
    );

    const created = findEquipmentByIdOrUuid(db, Number(info.lastInsertRowid))!;

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "CREATE",
      entity: "catalog_equipment",
      entityId: created.id,
      summary: `Equipamento cadastrado: ${created.name}${created.patrimony ? ` (${created.patrimony})` : ""}`,
      after: created,
      ipAddress
    });

    return created;
  });
}

export function updateCatalogEquipment(
  db: DatabaseSync,
  idOrUuid: { id?: number; clientUuid?: string },
  input: {
    name?: string;
    patrimony?: string;
    category_id?: number | null;
    category?: string;
    ownership_type?: EquipmentOwnership;
    condition_status?: EquipmentCondition;
    origin_sector_id?: number | null;
    origin?: string;
    received_from?: string;
    received_at?: string;
    reason?: string;
    notes?: string;
    active?: boolean;
    expected_version?: number;
  },
  actor: AuthUser,
  ipAddress: string
): CatalogEquipmentRow {
  const current = findEquipmentByIdOrUuid(db, idOrUuid.id, idOrUuid.clientUuid);
  if (!current) {
    throw new NotFoundError("Equipamento não encontrado.");
  }

  if (input.expected_version !== undefined && input.expected_version !== current.version) {
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "SYNC_CONFLICT",
      entity: "catalog_equipment",
      entityId: current.id,
      summary: `Conflito de versão no equipamento ${current.name}`,
      before: current,
      after: input,
      ipAddress
    });
    throw new ConflictError("Este equipamento foi atualizado por outro usuário.", { current });
  }

  const conditionChanged =
    input.condition_status !== undefined && input.condition_status !== current.condition_status;
  if (conditionChanged && input.condition_status === "emprestado") {
    throw new BadRequestError("A situação \"Emprestado\" é definida automaticamente ao registrar uma movimentação.");
  }
  if (conditionChanged && input.condition_status === "devolvido_dono") {
    throw new BadRequestError("Use a ação \"Devolver ao dono\" para registrar a devolução de um equipamento de terceiro.");
  }
  const openMovement = findOpenMovement(db, current.id);
  if (openMovement && (conditionChanged || input.active === false)) {
    throw new ConflictError(
      `O equipamento está fora na movimentação ${openMovement.document_code}. Registre a devolução antes de alterar a situação.`
    );
  }

  const nextReceivedAt = input.received_at ?? current.received_at ?? current.created_at;
  if (current.owner_returned_at && new Date(nextReceivedAt).getTime() > new Date(current.owner_returned_at).getTime()) {
    throw new BadRequestError("A data de recebimento não pode ser posterior à devolução ao dono.");
  }

  const resolvedOrigin = resolveOriginFields(
    db,
    input.origin_sector_id,
    input.origin,
    current.origin_sector_id,
    current.origin
  );
  const resolvedCategory = resolveCategoryFields(
    db,
    input.category_id,
    input.category,
    current.category_id,
    current.category
  );

  const nextPat = input.patrimony !== undefined ? input.patrimony.trim() || null : current.patrimony;
  if (nextPat) {
    const dup = db
      .prepare("SELECT id FROM catalog_equipments WHERE LOWER(patrimony) = LOWER(?) AND id != ?")
      .get(nextPat, current.id);
    if (dup) {
      throw new ConflictError("Já existe outro equipamento com este patrimônio.");
    }
  }

  const now = new Date().toISOString();
  return withTransaction(db, () => {
    db.prepare(`
      UPDATE catalog_equipments SET
        name = ?,
        patrimony = ?,
        category_id = ?,
        category = ?,
        ownership_type = ?,
        condition_status = ?,
        origin_sector_id = ?,
        origin = ?,
        received_from = ?,
        received_at = ?,
        reason = ?,
        notes = ?,
        active = ?,
        version = version + 1,
        updated_by_id = ?,
        updated_by_name = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      input.name !== undefined ? input.name.trim() : current.name,
      nextPat,
      resolvedCategory.categoryId,
      resolvedCategory.category,
      input.ownership_type !== undefined ? input.ownership_type : current.ownership_type,
      input.condition_status !== undefined ? input.condition_status : current.condition_status,
      resolvedOrigin.originSectorId,
      resolvedOrigin.origin,
      input.received_from !== undefined ? input.received_from.trim() : current.received_from,
      nextReceivedAt,
      input.reason !== undefined ? input.reason.trim() : current.reason,
      input.notes !== undefined ? input.notes.trim() : current.notes,
      input.active !== undefined ? (input.active ? 1 : 0) : current.active,
      actor.id,
      actor.full_name,
      now,
      current.id
    );

    const updated = findEquipmentByIdOrUuid(db, current.id)!;
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action:
        input.condition_status !== undefined && input.condition_status !== current.condition_status
          ? "STATUS_CHANGE"
          : "UPDATE",
      entity: "catalog_equipment",
      entityId: updated.id,
      summary: `Equipamento atualizado: ${updated.name} (${updated.condition_status})`,
      before: current,
      after: updated,
      ipAddress
    });

    return updated;
  });
}

/**
 * Registra a devolução de um equipamento de terceiro/outro setor ao dono.
 * O equipamento sai do acervo ativo (active = 0) com situação "devolvido_dono" e o histórico fica preservado.
 */
export function returnEquipmentToOwner(
  db: DatabaseSync,
  idOrUuid: { id?: number; clientUuid?: string },
  input: { returned_at?: string; received_by: string; notes?: string; expected_version?: number },
  actor: AuthUser,
  ipAddress: string
): CatalogEquipmentRow {
  const current = findEquipmentByIdOrUuid(db, idOrUuid.id, idOrUuid.clientUuid);
  if (!current) {
    throw new NotFoundError("Equipamento não encontrado.");
  }
  if (current.condition_status === "devolvido_dono") {
    return current;
  }
  if (input.expected_version !== undefined && input.expected_version !== current.version) {
    throw new ConflictError("Este equipamento foi atualizado por outro usuário.", { current });
  }
  if (current.ownership_type !== "terceiro") {
    throw new BadRequestError("Só equipamentos recebidos de terceiros ou de outro setor podem ser devolvidos ao dono.");
  }
  const open = findOpenMovement(db, current.id);
  if (open) {
    throw new ConflictError(
      `O equipamento está fora na movimentação ${open.document_code}. Registre a devolução dela antes.`
    );
  }

  const now = new Date().toISOString();
  const returnedAt = input.returned_at || now;
  const baselineDate = current.received_at || current.created_at;
  if (new Date(returnedAt).getTime() < new Date(baselineDate).getTime()) {
    throw new BadRequestError("A data de devolução ao dono não pode ser anterior ao recebimento na TI.");
  }
  const notes = input.notes?.trim()
    ? [current.notes, `Devolução ao dono: ${input.notes.trim()}`].filter(Boolean).join("\n")
    : current.notes;

  return withTransaction(db, () => {
    db.prepare(`
      UPDATE catalog_equipments SET
        condition_status = 'devolvido_dono',
        active = 0,
        owner_returned_at = ?,
        owner_received_by = ?,
        owner_returned_by_name = ?,
        notes = ?,
        version = version + 1,
        updated_by_id = ?,
        updated_by_name = ?,
        updated_at = ?
      WHERE id = ?
    `).run(returnedAt, input.received_by.trim(), actor.full_name, notes, actor.id, actor.full_name, now, current.id);

    const updated = findEquipmentByIdOrUuid(db, current.id)!;
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "RETURN_TO_OWNER",
      entity: "catalog_equipment",
      entityId: updated.id,
      summary: `Equipamento ${updated.name} devolvido ao dono (recebido por ${input.received_by.trim()})`,
      before: current,
      after: updated,
      ipAddress
    });
    return updated;
  });
}

export function deleteCatalogEquipment(
  db: DatabaseSync,
  id: number,
  actor: AuthUser,
  ipAddress: string
): void {
  const current = findEquipmentByIdOrUuid(db, id);
  if (!current) {
    throw new NotFoundError("Equipamento não encontrado.");
  }

  const openMovement = findOpenMovement(db, current.id);
  if (openMovement) {
    throw new ConflictError(
      `O equipamento está fora na movimentação ${openMovement.document_code}. Registre a devolução antes de excluir.`
    );
  }

  withTransaction(db, () => {
    db.prepare("DELETE FROM catalog_equipments WHERE id = ?").run(current.id);
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "DELETE",
      entity: "catalog_equipment",
      entityId: current.id,
      summary: `Equipamento removido: ${current.name}`,
      before: current,
      ipAddress
    });
  });
}
