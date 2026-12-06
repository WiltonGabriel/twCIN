import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "../../db/connection.js";
import { writeAuditLog } from "../../security/audit.js";
import type { AuthUser } from "../../security/auth.js";
import { conditionForMovement, setEquipmentConditionFromMovement } from "../equipmentState.js";
import { BadRequestError, ConflictError, NotFoundError } from "../errors.js";
import {
  assertCompletedAfterOut,
  assertDueAfterOut,
  assertOutboundEquipmentAvailable,
  buildLocationsAndDepartment,
  defaultCreationTitle,
  defaultDueAt,
  defaultInitialStatus,
  generateNextDocumentCode,
  insertMovementEvent,
  resolveEquipmentRef
} from "./helpers.js";
import { findMovementByIdOrUuid } from "./queries.js";
import {
  ALLOWED_STATUSES,
  CLOSED_STATUSES,
  STATUS_LABELS_PT,
  type CreateMovementInput,
  type MovementRow,
  type MovementStatus,
  type MovementType,
  type UpdateMovementInput
} from "./types.js";

export function createMovementInTx(
  db: DatabaseSync,
  input: CreateMovementInput,
  actor: AuthUser,
  ipAddress: string
): MovementRow {
  const clientUuid = input.client_uuid || crypto.randomUUID();
  const existing = findMovementByIdOrUuid(db, undefined, clientUuid);
  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const movementType: MovementType = input.movement_type || "entrada";
  const isScheduled = input.status === "agendado";
  const status = defaultInitialStatus(movementType, input.status);

  if (isScheduled && !input.scheduled_at && !input.out_at) {
    throw new BadRequestError("Informe a data prevista para o agendamento.");
  }

  const scheduledAt = isScheduled ? input.scheduled_at || input.out_at || now : input.scheduled_at ?? null;
  const outAt = isScheduled ? scheduledAt! : input.out_at || now;
  const completedAt = status === "concluido" ? outAt : null;
  const isPermanent = movementType === "saida" && input.is_permanent ? 1 : 0;

  const resolvedEquipment = resolveEquipmentRef(db, input.equipment_id, input.equipment_client_uuid);
  if (movementType === "saida" && !isScheduled) {
    assertOutboundEquipmentAvailable(db, resolvedEquipment);
  }

  if (input.parent_movement_id) {
    const parent = findMovementByIdOrUuid(db, input.parent_movement_id);
    if (!parent) {
      throw new BadRequestError("Movimentação de origem vinculada não existe.");
    }
  }

  const patrimony = input.patrimony?.trim() || resolvedEquipment?.patrimony || "";
  const category = input.category?.trim() || resolvedEquipment?.category || "";
  const loc = buildLocationsAndDepartment(db, movementType, input);
  const contactPerson = (input.contact_person ?? input.received_by ?? "").trim();

  let dueAt: string | null = null;
  if (movementType === "saida" && !isPermanent) {
    dueAt = input.due_at !== undefined ? input.due_at : defaultDueAt(db, outAt);
    assertDueAfterOut(outAt, dueAt);
  } else if (movementType === "entrada" && input.due_at) {
    dueAt = input.due_at;
    assertDueAfterOut(outAt, dueAt);
  }

  const documentCode = generateNextDocumentCode(db);
  const info = db
    .prepare(
      `INSERT INTO movements (
         client_uuid, document_code, movement_type, equipment_id, equipment_name,
         patrimony, category, serial_number,
         origin_sector_id, origin_name, origin_location,
         destination_sector_id, destination_name, destination_location,
         department_sector_id, department_name,
         sector_id, sector_name, install_location,
         contact_person, received_by, reason, notes,
         status, is_permanent, version, out_at, due_at, scheduled_at,
         returned_at, completed_at, return_person, return_destination, parent_movement_id,
         cancelled_at, cancel_reason,
         registered_by_id, registered_by_name, returned_to_id, returned_to_name,
         created_at, updated_at
       ) VALUES (
         ?, ?, ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?,
         ?, ?, ?,
         ?, ?,
         ?, ?, ?,
         ?, ?, ?, ?,
         ?, ?, 1, ?, ?, ?,
         NULL, ?, '', '', ?,
         NULL, '',
         ?, ?, NULL, NULL,
         ?, ?
       )`
    )
    .run(
      clientUuid,
      documentCode,
      movementType,
      resolvedEquipment ? resolvedEquipment.id : null,
      input.equipment_name.trim(),
      patrimony,
      category,
      (input.serial_number ?? "").trim(),
      loc.originSectorId,
      loc.originName,
      loc.originLocation,
      loc.destinationSectorId,
      loc.destinationName,
      loc.destinationLocation,
      loc.departmentSectorId,
      loc.departmentName,
      loc.legacySectorId,
      loc.legacySectorName,
      loc.legacyInstallLocation,
      contactPerson,
      contactPerson,
      (input.reason ?? "").trim(),
      (input.notes ?? "").trim(),
      status,
      isPermanent,
      outAt,
      dueAt,
      scheduledAt,
      completedAt,
      input.parent_movement_id ?? null,
      actor.id,
      actor.full_name,
      now,
      now
    );

  const created = findMovementByIdOrUuid(db, Number(info.lastInsertRowid))!;
  insertMovementEvent(db, {
    movementId: created.id,
    eventType: "created",
    fromStatus: null,
    toStatus: created.status,
    title: defaultCreationTitle(movementType, created.status, isPermanent === 1),
    note: created.reason || created.notes,
    eventAt: created.scheduled_at && created.status === "agendado" ? created.scheduled_at : created.out_at,
    actor
  });

  writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action: "CREATE",
    entity: "movement",
    entityId: created.id,
    summary: `${created.document_code} (${created.movement_type}): ${created.equipment_name} (${created.origin_name} → ${created.destination_name})`,
    after: created,
    ipAddress
  });

  const targetCond = conditionForMovement({
    movement_type: created.movement_type,
    status: created.status,
    is_permanent: created.is_permanent,
    ownership_type: resolvedEquipment?.ownership_type
  });
  setEquipmentConditionFromMovement(db, created.equipment_id, targetCond, created.document_code, actor, ipAddress);

  return created;
}

export function createMovement(
  db: DatabaseSync,
  input: CreateMovementInput,
  actor: AuthUser,
  ipAddress: string
): MovementRow {
  const clientUuid = input.client_uuid || crypto.randomUUID();
  const existing = findMovementByIdOrUuid(db, undefined, clientUuid);
  if (existing) {
    return existing;
  }
  return withTransaction(db, () => createMovementInTx(db, { ...input, client_uuid: clientUuid }, actor, ipAddress));
}

export function updateMovement(
  db: DatabaseSync,
  idOrUuid: { id?: number; clientUuid?: string },
  input: UpdateMovementInput,
  actor: AuthUser,
  ipAddress: string
): MovementRow {
  const current = findMovementByIdOrUuid(db, idOrUuid.id, idOrUuid.clientUuid);
  if (!current) {
    throw new NotFoundError("Movimentação não encontrada.");
  }

  if (input.expected_version !== undefined && input.expected_version !== current.version) {
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "SYNC_CONFLICT",
      entity: "movement",
      entityId: current.id,
      summary: `Conflito de versão na movimentação ${current.document_code}`,
      before: current,
      after: input,
      ipAddress
    });
    throw new ConflictError("Esta movimentação foi atualizada por outro usuário.", { current });
  }

  const now = new Date().toISOString();
  const nextType: MovementType = input.movement_type ?? current.movement_type;
  const nextPermanent = input.is_permanent !== undefined ? (input.is_permanent ? 1 : 0) : current.is_permanent;
  const nextStatus: MovementStatus = input.status ?? current.status;

  if (!ALLOWED_STATUSES[nextType].includes(nextStatus)) {
    throw new BadRequestError(`A situação "${STATUS_LABELS_PT[nextStatus]}" não é compatível com o tipo "${nextType}".`);
  }

  const nextScheduledAt = input.scheduled_at !== undefined ? input.scheduled_at : current.scheduled_at;
  if (nextStatus === "agendado" && !nextScheduledAt) {
    throw new BadRequestError("Uma movimentação agendada precisa de data prevista.");
  }

  const nextOutAt = input.out_at !== undefined ? input.out_at : current.out_at;
  const wasClosed = CLOSED_STATUSES.includes(current.status);
  const isClosed = CLOSED_STATUSES.includes(nextStatus);

  let nextCompletedAt = input.completed_at !== undefined ? input.completed_at : current.completed_at;
  let nextReturnedAt = input.returned_at !== undefined ? input.returned_at : current.returned_at;
  let nextCancelledAt = current.cancelled_at;
  let nextReturnedToId = current.returned_to_id;
  let nextReturnedToName = current.returned_to_name;

  if (isClosed && !wasClosed) {
    const closeTimestamp = nextCompletedAt || nextReturnedAt || now;
    if (nextStatus === "cancelado") {
      nextCancelledAt = closeTimestamp;
    } else {
      nextCompletedAt = closeTimestamp;
      if (nextStatus === "devolvido") {
        nextReturnedAt = closeTimestamp;
        nextReturnedToId = actor.id;
        nextReturnedToName = actor.full_name;
      }
    }
  } else if (!isClosed && wasClosed) {
    nextCompletedAt = null;
    nextReturnedAt = null;
    nextCancelledAt = null;
    nextReturnedToId = null;
    nextReturnedToName = null;
  }

  if (nextStatus === "devolvido" && input.returned_at === null) {
    throw new BadRequestError("Uma movimentação devolvida precisa ter data de devolução.");
  }
  if (isClosed && nextStatus !== "cancelado" && input.completed_at === null) {
    throw new BadRequestError("Uma movimentação concluída precisa ter data de conclusão.");
  }
  if (nextStatus === "devolvido" && !nextReturnedAt) {
    nextReturnedAt = nextCompletedAt || now;
    nextCompletedAt = nextReturnedAt;
  }
  if (!isClosed && (input.returned_at || input.completed_at)) {
    throw new BadRequestError("Só é possível informar data de conclusão/devolução em movimentações encerradas.");
  }
  assertCompletedAfterOut(nextOutAt, nextCompletedAt || nextReturnedAt);

  let nextDueAt = input.due_at !== undefined ? input.due_at : current.due_at;
  if (nextType === "saida" && nextPermanent === 1) {
    nextDueAt = null;
  } else if (nextType === "saida" && current.movement_type !== "saida" && input.due_at === undefined) {
    nextDueAt = defaultDueAt(db, nextOutAt);
  }
  assertDueAfterOut(nextOutAt, nextDueAt);

  return withTransaction(db, () => {
    const resolvedInputEquipment =
      input.equipment_id !== undefined || input.equipment_client_uuid !== undefined
        ? resolveEquipmentRef(db, input.equipment_id, input.equipment_client_uuid)
        : undefined;
    const nextEquipmentId =
      resolvedInputEquipment !== undefined ? (resolvedInputEquipment ? resolvedInputEquipment.id : null) : current.equipment_id;
    const equipmentChanged = nextEquipmentId !== current.equipment_id;
    const wasOutboundOpen = current.movement_type === "saida" && current.status === "em_uso";
    const isOutboundOpen = nextType === "saida" && nextStatus === "em_uso";

    if (isOutboundOpen && (equipmentChanged || !wasOutboundOpen)) {
      const equipForCheck =
        resolvedInputEquipment ??
        (nextEquipmentId
          ? (db
              .prepare("SELECT id, name, active, condition_status FROM catalog_equipments WHERE id = ?")
              .get(nextEquipmentId) as { id: number; name: string; active: number; condition_status: string } | undefined)
          : null);
      assertOutboundEquipmentAvailable(db, equipForCheck, current.id);
    }

    const loc = buildLocationsAndDepartment(db, nextType, {
      origin_sector_id: input.origin_sector_id !== undefined ? input.origin_sector_id : current.origin_sector_id,
      origin_name: input.origin_name !== undefined ? input.origin_name : current.origin_name,
      origin_location: input.origin_location !== undefined ? input.origin_location : current.origin_location,
      destination_sector_id:
        input.destination_sector_id !== undefined ? input.destination_sector_id : current.destination_sector_id,
      destination_name: input.destination_name !== undefined ? input.destination_name : current.destination_name,
      destination_location:
        input.destination_location !== undefined
          ? input.destination_location
          : input.install_location !== undefined
            ? input.install_location
            : current.destination_location,
      department_sector_id:
        input.department_sector_id !== undefined
          ? input.department_sector_id
          : input.sector_id !== undefined
            ? input.sector_id
            : current.department_sector_id,
      department_name:
        input.department_name !== undefined
          ? input.department_name
          : input.sector_name !== undefined
            ? input.sector_name
            : current.department_name
    });

    const nextContactPerson =
      input.contact_person !== undefined
        ? input.contact_person.trim()
        : input.received_by !== undefined
          ? input.received_by.trim()
          : current.contact_person;

    db.prepare(
      `UPDATE movements SET
         movement_type = ?,
         equipment_id = ?,
         equipment_name = ?,
         patrimony = ?,
         category = ?,
         serial_number = ?,
         origin_sector_id = ?,
         origin_name = ?,
         origin_location = ?,
         destination_sector_id = ?,
         destination_name = ?,
         destination_location = ?,
         department_sector_id = ?,
         department_name = ?,
         sector_id = ?,
         sector_name = ?,
         install_location = ?,
         contact_person = ?,
         received_by = ?,
         reason = ?,
         notes = ?,
         is_permanent = ?,
         out_at = ?,
         due_at = ?,
         scheduled_at = ?,
         returned_at = ?,
         completed_at = ?,
         return_person = ?,
         return_destination = ?,
         cancelled_at = ?,
         cancel_reason = ?,
         status = ?,
         returned_to_id = ?,
         returned_to_name = ?,
         version = version + 1,
         updated_at = ?
       WHERE id = ?`
    ).run(
      nextType,
      nextEquipmentId,
      input.equipment_name !== undefined ? input.equipment_name.trim() : current.equipment_name,
      input.patrimony !== undefined ? input.patrimony.trim() : current.patrimony,
      input.category !== undefined ? input.category.trim() : current.category,
      input.serial_number !== undefined ? input.serial_number.trim() : current.serial_number,
      loc.originSectorId,
      loc.originName,
      loc.originLocation,
      loc.destinationSectorId,
      loc.destinationName,
      loc.destinationLocation,
      loc.departmentSectorId,
      loc.departmentName,
      loc.legacySectorId,
      loc.legacySectorName,
      loc.legacyInstallLocation,
      nextContactPerson,
      nextContactPerson,
      input.reason !== undefined ? input.reason.trim() : current.reason,
      input.notes !== undefined ? input.notes.trim() : current.notes,
      nextPermanent,
      nextOutAt,
      nextDueAt,
      nextScheduledAt,
      nextReturnedAt,
      nextCompletedAt,
      input.return_person !== undefined ? input.return_person.trim() : current.return_person,
      input.return_destination !== undefined ? input.return_destination.trim() : current.return_destination,
      nextCancelledAt,
      input.cancel_reason !== undefined ? input.cancel_reason.trim() : current.cancel_reason,
      nextStatus,
      nextReturnedToId,
      nextReturnedToName,
      now,
      current.id
    );

    const updated = findMovementByIdOrUuid(db, current.id)!;

    if (nextStatus !== current.status) {
      insertMovementEvent(db, {
        movementId: updated.id,
        eventType: nextStatus === "devolvido" ? "returned" : nextStatus === "cancelado" ? "cancelled" : "status_change",
        fromStatus: current.status,
        toStatus: nextStatus,
        title: `Situação alterada para ${STATUS_LABELS_PT[nextStatus]}`,
        note: input.event_note || "",
        eventAt: now,
        actor
      });
    } else if (nextScheduledAt !== current.scheduled_at && updated.status === "agendado") {
      insertMovementEvent(db, {
        movementId: updated.id,
        eventType: "rescheduled",
        fromStatus: current.status,
        toStatus: updated.status,
        title: "Agendamento remarcado",
        note: input.event_note || `Nova data prevista: ${new Date(nextScheduledAt!).toLocaleString("pt-BR")}`,
        eventAt: now,
        actor
      });
    } else if (input.event_note) {
      insertMovementEvent(db, {
        movementId: updated.id,
        eventType: "edited",
        title: "Registro atualizado",
        note: input.event_note,
        eventAt: now,
        actor
      });
    }

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: nextStatus === "devolvido" && current.status !== "devolvido" ? "RETURN" : "UPDATE",
      entity: "movement",
      entityId: updated.id,
      summary: `Movimentação ${updated.document_code} atualizada (${STATUS_LABELS_PT[updated.status]})`,
      before: current,
      after: updated,
      ipAddress
    });

    if (equipmentChanged && wasOutboundOpen) {
      setEquipmentConditionFromMovement(
        db,
        current.equipment_id,
        "disponivel",
        `movimentação ${updated.document_code}`,
        actor,
        ipAddress
      );
    }
    const equipRow = updated.equipment_id
      ? (db.prepare("SELECT ownership_type FROM catalog_equipments WHERE id = ?").get(updated.equipment_id) as
          | { ownership_type: string }
          | undefined)
      : undefined;
    const nextCond = conditionForMovement({
      movement_type: updated.movement_type,
      status: updated.status,
      is_permanent: updated.is_permanent,
      ownership_type: equipRow?.ownership_type
    });
    setEquipmentConditionFromMovement(db, updated.equipment_id, nextCond, `movimentação ${updated.document_code}`, actor, ipAddress, {
      returnPerson: updated.return_person,
      completedAt: updated.completed_at || updated.returned_at
    });

    return updated;
  });
}

export function deleteMovement(
  db: DatabaseSync,
  id: number,
  actor: AuthUser,
  ipAddress: string
): void {
  const current = findMovementByIdOrUuid(db, id);
  if (!current) {
    throw new NotFoundError("Movimentação não encontrada.");
  }

  withTransaction(db, () => {
    db.prepare("DELETE FROM movements WHERE id = ?").run(current.id);

    if (current.equipment_id) {
      const anotherOpen = db
        .prepare(
          `SELECT id FROM movements
           WHERE equipment_id = ?
             AND status NOT IN ('agendado', 'devolvido', 'encaminhado', 'concluido', 'cancelado')
           LIMIT 1`
        )
        .get(current.equipment_id);
      if (!anotherOpen) {
        const equip = db
          .prepare("SELECT condition_status FROM catalog_equipments WHERE id = ?")
          .get(current.equipment_id) as { condition_status: string } | undefined;
        if (equip && ["emprestado", "em_uso", "manutencao", "avaliacao"].includes(equip.condition_status)) {
          setEquipmentConditionFromMovement(
            db,
            current.equipment_id,
            "disponivel",
            `exclusão de ${current.document_code}`,
            actor,
            ipAddress
          );
        }
      }
    }

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "DELETE",
      entity: "movement",
      entityId: current.id,
      summary: `Movimentação ${current.document_code} removida (${current.equipment_name})`,
      before: current,
      ipAddress
    });
  });
}
