import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "../../db/connection.js";
import { writeAuditLog } from "../../security/audit.js";
import type { AuthUser } from "../../security/auth.js";
import { conditionForMovement, setEquipmentConditionFromMovement } from "../equipmentState.js";
import { BadRequestError, ConflictError, NotFoundError } from "../errors.js";
import {
  assertCompletedAfterOut,
  assertOutboundEquipmentAvailable,
  defaultDueAt,
  defaultInitialStatus,
  insertMovementEvent
} from "./helpers.js";
import { createMovementInTx } from "./mutations.js";
import { findMovementByIdOrUuid } from "./queries.js";
import {
  ALLOWED_STATUSES,
  CLOSED_STATUSES,
  STATUS_LABELS_PT,
  type AddMovementEventInput,
  type CompleteMovementInput,
  type ConfirmMovementInput,
  type MovementEventRow,
  type MovementRow
} from "./types.js";

export function addMovementEvent(
  db: DatabaseSync,
  idOrUuid: { id?: number; clientUuid?: string },
  input: AddMovementEventInput,
  actor: AuthUser,
  ipAddress: string
): { item: MovementRow; event: MovementEventRow } {
  const current = findMovementByIdOrUuid(db, idOrUuid.id, idOrUuid.clientUuid);
  if (!current) {
    throw new NotFoundError("Movimentação não encontrada.");
  }

  if (input.expected_version !== undefined && input.expected_version !== current.version) {
    throw new ConflictError("Esta movimentação foi atualizada por outro usuário.", { current });
  }

  const nextStatus = input.status ?? current.status;
  if (!ALLOWED_STATUSES[current.movement_type].includes(nextStatus)) {
    throw new BadRequestError(`A situação "${STATUS_LABELS_PT[nextStatus]}" não é válida para este tipo.`);
  }
  if (CLOSED_STATUSES.includes(nextStatus) && nextStatus !== current.status) {
    throw new BadRequestError("Use a ação de conclusão/devolução para encerrar a movimentação.");
  }

  const note = (input.note ?? "").trim();
  const statusChanged = nextStatus !== current.status;
  if (!statusChanged && !note && !input.title?.trim()) {
    throw new BadRequestError("Informe uma nova situação ou uma observação para registrar.");
  }

  const now = new Date().toISOString();
  const eventAt = input.event_at || now;

  return withTransaction(db, () => {
    db.prepare(
      `UPDATE movements SET
         status = ?,
         version = version + 1,
         updated_at = ?
       WHERE id = ?`
    ).run(nextStatus, now, current.id);

    const updated = findMovementByIdOrUuid(db, current.id)!;
    const title =
      input.title?.trim() ||
      (statusChanged ? `Etapa atualizada: ${STATUS_LABELS_PT[nextStatus]}` : "Atualização registrada");

    const event = insertMovementEvent(db, {
      movementId: updated.id,
      eventType: statusChanged ? "status_change" : "note",
      fromStatus: statusChanged ? current.status : null,
      toStatus: statusChanged ? nextStatus : null,
      title,
      note,
      eventAt,
      actor
    });

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: statusChanged ? "STATUS_CHANGE" : "UPDATE",
      entity: "movement",
      entityId: updated.id,
      summary: `${updated.document_code}: ${title}`,
      before: current,
      after: updated,
      ipAddress
    });

    if (statusChanged) {
      const targetCond = conditionForMovement({
        movement_type: updated.movement_type,
        status: updated.status,
        is_permanent: updated.is_permanent
      });
      setEquipmentConditionFromMovement(db, updated.equipment_id, targetCond, `${updated.document_code}`, actor, ipAddress);
    }

    return { item: updated, event };
  });
}

export function confirmMovement(
  db: DatabaseSync,
  idOrUuid: { id?: number; clientUuid?: string },
  input: ConfirmMovementInput,
  actor: AuthUser,
  ipAddress: string
): MovementRow {
  const current = findMovementByIdOrUuid(db, idOrUuid.id, idOrUuid.clientUuid);
  if (!current) {
    throw new NotFoundError("Movimentação não encontrada.");
  }
  if (current.status !== "agendado") {
    return current;
  }
  if (input.expected_version !== undefined && input.expected_version !== current.version) {
    throw new ConflictError("Esta movimentação foi atualizada por outro usuário.", { current });
  }

  const now = new Date().toISOString();
  const occurredAt = input.occurred_at || now;
  const nextStatus = defaultInitialStatus(
    current.movement_type,
    input.initial_status && input.initial_status !== "agendado" ? input.initial_status : undefined
  );
  const completedAt = nextStatus === "concluido" ? occurredAt : null;
  const nextContact = input.contact_person !== undefined ? input.contact_person.trim() : current.contact_person;

  return withTransaction(db, () => {
    if (current.movement_type === "saida" && current.equipment_id) {
      const equip = db
        .prepare("SELECT id, name, active, condition_status FROM catalog_equipments WHERE id = ?")
        .get(current.equipment_id) as
        | { id: number; name: string; active: number; condition_status: string }
        | undefined;
      assertOutboundEquipmentAvailable(db, equip, current.id);
    }

    let nextDueAt = current.due_at;
    if (current.movement_type === "saida" && current.is_permanent === 0 && !nextDueAt) {
      nextDueAt = defaultDueAt(db, occurredAt);
    }

    db.prepare(
      `UPDATE movements SET
         status = ?,
         out_at = ?,
         due_at = ?,
         completed_at = ?,
         contact_person = ?,
         received_by = ?,
         version = version + 1,
         updated_at = ?
       WHERE id = ?`
    ).run(nextStatus, occurredAt, nextDueAt, completedAt, nextContact, nextContact, now, current.id);

    const updated = findMovementByIdOrUuid(db, current.id)!;
    const predictedDay = current.scheduled_at ? current.scheduled_at.slice(0, 10) : null;
    const effectiveDay = occurredAt.slice(0, 10);
    const dateNote =
      predictedDay && predictedDay !== effectiveDay
        ? `Prevista para ${new Date(current.scheduled_at!).toLocaleDateString("pt-BR")}; realizada em ${new Date(occurredAt).toLocaleDateString("pt-BR")}.`
        : "";
    const mergedNote = [dateNote, input.note?.trim()].filter(Boolean).join(" ");

    insertMovementEvent(db, {
      movementId: updated.id,
      eventType: "confirmed",
      fromStatus: "agendado",
      toStatus: nextStatus,
      title: "Agendamento confirmado como realizado",
      note: mergedNote,
      eventAt: occurredAt,
      actor
    });

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "CONFIRM",
      entity: "movement",
      entityId: updated.id,
      summary: `Agendamento ${updated.document_code} confirmado (${updated.equipment_name})`,
      before: current,
      after: updated,
      ipAddress
    });

    const targetCond = conditionForMovement({
      movement_type: updated.movement_type,
      status: updated.status,
      is_permanent: updated.is_permanent
    });
    setEquipmentConditionFromMovement(db, updated.equipment_id, targetCond, updated.document_code, actor, ipAddress);

    return updated;
  });
}

export function completeMovement(
  db: DatabaseSync,
  idOrUuid: { id?: number; clientUuid?: string },
  input: CompleteMovementInput,
  actor: AuthUser,
  ipAddress: string
): { item: MovementRow; followup?: MovementRow } {
  const current = findMovementByIdOrUuid(db, idOrUuid.id, idOrUuid.clientUuid);
  if (!current) {
    throw new NotFoundError("Movimentação não encontrada.");
  }
  if (current.status === input.outcome) {
    return { item: current };
  }
  if (CLOSED_STATUSES.includes(current.status)) {
    throw new BadRequestError(`Esta movimentação já está encerrada como "${STATUS_LABELS_PT[current.status]}".`);
  }
  if (input.expected_version !== undefined && input.expected_version !== current.version) {
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "SYNC_CONFLICT",
      entity: "movement",
      entityId: current.id,
      summary: `Conflito ao encerrar ${current.document_code}`,
      before: current,
      after: input,
      ipAddress
    });
    throw new ConflictError("Esta movimentação foi atualizada por outro usuário.", { current });
  }

  const now = new Date().toISOString();
  const completedAt = input.completed_at || now;
  if (input.outcome !== "cancelado") {
    assertCompletedAfterOut(current.out_at, completedAt);
  }

  const returnPerson = input.return_person?.trim() || current.return_person;
  const returnDestination =
    input.return_destination?.trim() ||
    current.return_destination ||
    (input.outcome === "devolvido"
      ? current.movement_type === "entrada"
        ? current.origin_name
        : "Setor de TI"
      : "");
  const cancelReason = input.outcome === "cancelado" ? (input.cancel_reason || input.note || "").trim() : current.cancel_reason;

  return withTransaction(db, () => {
    const isCancel = input.outcome === "cancelado";
    const isReturned = input.outcome === "devolvido";

    db.prepare(
      `UPDATE movements SET
         status = ?,
         completed_at = ?,
         returned_at = ?,
         return_person = ?,
         return_destination = ?,
         cancelled_at = ?,
         cancel_reason = ?,
         returned_to_id = ?,
         returned_to_name = ?,
         version = version + 1,
         updated_at = ?
       WHERE id = ?`
    ).run(
      input.outcome,
      isCancel ? null : completedAt,
      isReturned ? completedAt : null,
      returnPerson,
      returnDestination,
      isCancel ? completedAt : null,
      cancelReason,
      isReturned ? actor.id : current.returned_to_id,
      isReturned ? actor.full_name : current.returned_to_name,
      now,
      current.id
    );

    const updated = findMovementByIdOrUuid(db, current.id)!;
    const title =
      input.outcome === "devolvido"
        ? returnDestination
          ? `Devolvido para ${returnDestination}`
          : "Devolução registrada"
        : input.outcome === "encaminhado"
          ? returnDestination
            ? `Encaminhado para ${returnDestination}`
            : "Item encaminhado"
          : input.outcome === "cancelado"
            ? "Movimentação cancelada"
            : "Atendimento concluído";

    const noteParts = [
      returnPerson ? `Responsável: ${returnPerson}` : "",
      input.note?.trim() || (isCancel ? cancelReason : "")
    ].filter(Boolean);

    insertMovementEvent(db, {
      movementId: updated.id,
      eventType: isCancel ? "cancelled" : isReturned ? "returned" : input.outcome === "encaminhado" ? "forwarded" : "completed",
      fromStatus: current.status,
      toStatus: updated.status,
      title,
      note: noteParts.join(" · "),
      eventAt: completedAt,
      actor
    });

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: isReturned ? "RETURN" : isCancel ? "CANCEL" : "COMPLETE",
      entity: "movement",
      entityId: updated.id,
      summary: `${updated.document_code}: ${title} (${updated.equipment_name})`,
      before: current,
      after: updated,
      ipAddress
    });

    const equipRow = updated.equipment_id
      ? (db.prepare("SELECT ownership_type FROM catalog_equipments WHERE id = ?").get(updated.equipment_id) as
          | { ownership_type: string }
          | undefined)
      : undefined;
    const targetCond = conditionForMovement({
      movement_type: updated.movement_type,
      status: updated.status,
      is_permanent: updated.is_permanent,
      ownership_type: equipRow?.ownership_type
    });
    setEquipmentConditionFromMovement(db, updated.equipment_id, targetCond, updated.document_code, actor, ipAddress, {
      returnPerson,
      completedAt
    });

    // Cria movimentação encadeada na mesma transação para manter atomicidade no node:sqlite.
    let followup: MovementRow | undefined;
    if (input.outcome === "encaminhado" && input.followup) {
      followup = createMovementInTx(
        db,
        {
          ...input.followup,
          equipment_id: input.followup.equipment_id ?? updated.equipment_id,
          equipment_name: input.followup.equipment_name || updated.equipment_name,
          patrimony: input.followup.patrimony ?? updated.patrimony,
          serial_number: input.followup.serial_number ?? updated.serial_number,
          category: input.followup.category ?? updated.category,
          parent_movement_id: updated.id
        },
        actor,
        ipAddress
      );
    }

    return { item: updated, ...(followup ? { followup } : {}) };
  });
}

export function returnMovement(
  db: DatabaseSync,
  idOrUuid: { id?: number; clientUuid?: string },
  input: { returned_at?: string; return_person?: string; return_destination?: string; notes?: string; expected_version?: number },
  actor: AuthUser,
  ipAddress: string
): MovementRow {
  return completeMovement(
    db,
    idOrUuid,
    {
      outcome: "devolvido",
      completed_at: input.returned_at,
      return_person: input.return_person,
      return_destination: input.return_destination,
      note: input.notes,
      expected_version: input.expected_version
    },
    actor,
    ipAddress
  ).item;
}
