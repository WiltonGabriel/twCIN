import { applyLocalEquipmentCondition, offlineDb } from "../../offline/db";
import { apiRequest, isNetworkError } from "../../services/api";
import type { MovementEventItem, MovementItem } from "../../types";
import { MOVEMENT_STATUS_LABELS } from "../../types/labels";
import {
  defaultOptimisticStatus,
  localNextVersion,
  nextTempId,
  optimisticEquipmentCondition,
  resolveOfflineEquipmentPayload
} from "./localStore";
import type {
  AddMovementEventPayload,
  CompleteMovementPayload,
  ConfirmMovementPayload,
  CreateMovementPayload,
  SyncActionContext,
  UpdateMovementPayload
} from "./types";

export function createMovementActions({ user, syncNow, queueMutation }: SyncActionContext) {
  const createMovement = async (payload: CreateMovementPayload): Promise<MovementItem | undefined> => {
    if (!user) return undefined;
    const client_uuid = crypto.randomUUID();
    const now = new Date().toISOString();
    const dependsOnOfflineEquipment = Boolean(payload.equipment_id && payload.equipment_id < 0);

    if (navigator.onLine && !dependsOnOfflineEquipment) {
      try {
        const res = await apiRequest<{ item: MovementItem }>("/api/movements", {
          method: "POST",
          body: JSON.stringify({ ...payload, client_uuid })
        });
        await syncNow();
        return res.item;
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }

    const status = defaultOptimisticStatus(payload.movement_type, payload.status);
    const tempId = nextTempId();
    const isScheduled = status === "agendado";
    const scheduledAt = isScheduled ? payload.scheduled_at || payload.out_at || now : payload.scheduled_at ?? null;
    const outAt = isScheduled ? scheduledAt! : payload.out_at ?? now;
    const originName =
      payload.origin_name?.trim() ||
      (payload.movement_type === "saida" ? "Setor de TI" : payload.department_name?.trim() || "Não informado");
    const destName =
      payload.destination_name?.trim() ||
      (payload.movement_type === "entrada" ? "Setor de TI" : payload.department_name?.trim() || "Não informado");
    const deptName = payload.department_name?.trim() || (payload.movement_type === "entrada" ? originName : destName);
    const contact = payload.contact_person?.trim() || "";

    const optimistic: MovementItem = {
      id: tempId,
      client_uuid,
      document_code: "PENDENTE",
      movement_type: payload.movement_type,
      equipment_id: payload.equipment_id ?? null,
      equipment_name: payload.equipment_name.trim(),
      patrimony: payload.patrimony?.trim() || "",
      category: payload.category?.trim() || "",
      serial_number: payload.serial_number?.trim() || "",
      origin_sector_id: payload.origin_sector_id ?? null,
      origin_name: originName,
      origin_location: payload.origin_location?.trim() || "",
      destination_sector_id: payload.destination_sector_id ?? null,
      destination_name: destName,
      destination_location: payload.destination_location?.trim() || "",
      department_sector_id: payload.department_sector_id ?? null,
      department_name: deptName,
      sector_id: payload.department_sector_id ?? null,
      sector_name: deptName,
      install_location: payload.destination_location?.trim() || payload.origin_location?.trim() || "",
      contact_person: contact,
      received_by: contact,
      reason: payload.reason?.trim() || "",
      notes: payload.notes?.trim() || "",
      status,
      is_permanent: payload.movement_type === "saida" && payload.is_permanent ? 1 : 0,
      version: 1,
      out_at: outAt,
      due_at: payload.due_at ?? null,
      scheduled_at: scheduledAt,
      returned_at: null,
      completed_at: status === "concluido" ? outAt : null,
      return_person: "",
      return_destination: "",
      parent_movement_id: payload.parent_movement_id ?? null,
      cancelled_at: null,
      cancel_reason: "",
      registered_by_id: user.id,
      registered_by_name: user.full_name,
      returned_to_id: null,
      returned_to_name: null,
      created_at: now,
      updated_at: now,
      _pendingSync: true
    };
    const optimisticEvent: MovementEventItem = {
      id: nextTempId(),
      movement_id: tempId,
      event_type: "created",
      from_status: null,
      to_status: status,
      title: isScheduled ? "Movimentação agendada" : "Movimentação registrada offline",
      note: optimistic.reason || optimistic.notes,
      event_at: outAt,
      actor_id: user.id,
      actor_name: user.full_name,
      created_at: now
    };
    await offlineDb.movements.put(optimistic);
    await offlineDb.movementEvents.put(optimisticEvent);
    await applyLocalEquipmentCondition(payload.equipment_id, optimisticEquipmentCondition(optimistic), true);
    const equipRef = await resolveOfflineEquipmentPayload(payload.equipment_id);
    await queueMutation({
      type: "movement.create",
      client_uuid,
      payload: { ...payload, ...equipRef, out_at: outAt, client_uuid },
      optimistic: { table: "movements", record: optimistic },
      optimisticEvent
    });
    if (navigator.onLine) void syncNow();
    return optimistic;
  };

  const updateMovement = async (item: MovementItem, patch: UpdateMovementPayload): Promise<void> => {
    if (!user) return;
    const now = new Date().toISOString();
    const dependsOnOfflineEquipment = Boolean(patch.equipment_id && patch.equipment_id < 0);

    if (navigator.onLine && item.id > 0 && !dependsOnOfflineEquipment) {
      try {
        await apiRequest<{ item: MovementItem }>(`/api/movements/${item.id}`, {
          method: "PATCH",
          body: JSON.stringify({ ...patch, expected_version: item.version })
        });
        await syncNow();
        return;
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }

    const updatedLocal: MovementItem = {
      ...item,
      ...patch,
      is_permanent: patch.is_permanent !== undefined ? (patch.is_permanent ? 1 : 0) : item.is_permanent,
      version: localNextVersion(item),
      updated_at: now,
      _pendingSync: true
    };
    await offlineDb.movements.put(updatedLocal);
    await applyLocalEquipmentCondition(updatedLocal.equipment_id, optimisticEquipmentCondition(updatedLocal), true);
    const equipRef = await resolveOfflineEquipmentPayload(patch.equipment_id);
    await queueMutation({
      type: "movement.update",
      ...(item.id > 0 ? { entity_id: item.id } : { client_uuid: item.client_uuid }),
      payload: { ...patch, ...equipRef, ...(item.id > 0 ? { expected_version: item.version } : {}) },
      optimistic: { table: "movements", record: updatedLocal }
    });
    if (navigator.onLine) void syncNow();
  };

  const confirmMovement = async (item: MovementItem, input: ConfirmMovementPayload = {}): Promise<void> => {
    if (!user) return;
    const now = new Date().toISOString();
    const occurredAt = input.occurred_at || now;

    if (navigator.onLine && item.id > 0) {
      try {
        await apiRequest<{ item: MovementItem }>(`/api/movements/${item.id}/confirm`, {
          method: "POST",
          body: JSON.stringify({ ...input, occurred_at: occurredAt, expected_version: item.version })
        });
        await syncNow();
        return;
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }

    const nextStatus = defaultOptimisticStatus(item.movement_type, input.initial_status);
    const updatedLocal: MovementItem = {
      ...item,
      status: nextStatus,
      out_at: occurredAt,
      completed_at: nextStatus === "concluido" ? occurredAt : item.completed_at,
      contact_person: input.contact_person ?? item.contact_person,
      version: localNextVersion(item),
      updated_at: now,
      _pendingSync: true
    };
    const optimisticEvent: MovementEventItem = {
      id: nextTempId(),
      movement_id: item.id,
      event_type: "confirmed",
      from_status: item.status,
      to_status: nextStatus,
      title: "Agendamento confirmado como realizado",
      note: input.note ?? "",
      event_at: occurredAt,
      actor_id: user.id,
      actor_name: user.full_name,
      created_at: now
    };
    await offlineDb.movements.put(updatedLocal);
    await offlineDb.movementEvents.put(optimisticEvent);
    await applyLocalEquipmentCondition(updatedLocal.equipment_id, optimisticEquipmentCondition(updatedLocal), true);
    await queueMutation({
      type: "movement.confirm",
      ...(item.id > 0 ? { entity_id: item.id } : { client_uuid: item.client_uuid }),
      payload: { ...input, occurred_at: occurredAt, ...(item.id > 0 ? { expected_version: item.version } : {}) },
      optimistic: { table: "movements", record: updatedLocal },
      optimisticEvent
    });
  };

  const completeMovement = async (
    item: MovementItem,
    input: CompleteMovementPayload
  ): Promise<{ followup?: MovementItem }> => {
    if (!user) return {};
    const now = new Date().toISOString();
    const completedAt = input.completed_at || now;

    if (navigator.onLine && item.id > 0) {
      try {
        const res = await apiRequest<{ item: MovementItem; followup?: MovementItem }>(
          `/api/movements/${item.id}/complete`,
          {
            method: "POST",
            body: JSON.stringify({ ...input, completed_at: completedAt, expected_version: item.version })
          }
        );
        await syncNow();
        return { followup: res.followup };
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }

    const isCancel = input.outcome === "cancelado";
    const isReturned = input.outcome === "devolvido";
    const updatedLocal: MovementItem = {
      ...item,
      status: input.outcome,
      completed_at: isCancel ? null : completedAt,
      returned_at: isReturned ? completedAt : null,
      return_person: input.return_person ?? item.return_person,
      return_destination: input.return_destination ?? item.return_destination,
      cancelled_at: isCancel ? completedAt : null,
      cancel_reason: isCancel ? input.cancel_reason || input.note || "" : item.cancel_reason,
      returned_to_id: isReturned ? user.id : item.returned_to_id,
      returned_to_name: isReturned ? user.full_name : item.returned_to_name,
      version: localNextVersion(item),
      updated_at: now,
      _pendingSync: true
    };
    const optimisticEvent: MovementEventItem = {
      id: nextTempId(),
      movement_id: item.id,
      event_type: isCancel ? "cancelled" : isReturned ? "returned" : "completed",
      from_status: item.status,
      to_status: input.outcome,
      title: `Movimentação ${MOVEMENT_STATUS_LABELS[input.outcome].toLowerCase()}`,
      note: input.note || input.cancel_reason || "",
      event_at: completedAt,
      actor_id: user.id,
      actor_name: user.full_name,
      created_at: now
    };
    await offlineDb.movements.put(updatedLocal);
    await offlineDb.movementEvents.put(optimisticEvent);
    await applyLocalEquipmentCondition(updatedLocal.equipment_id, optimisticEquipmentCondition(updatedLocal), true);
    await queueMutation({
      type: "movement.complete",
      ...(item.id > 0 ? { entity_id: item.id } : { client_uuid: item.client_uuid }),
      payload: { ...input, completed_at: completedAt, ...(item.id > 0 ? { expected_version: item.version } : {}) },
      optimistic: { table: "movements", record: updatedLocal },
      optimisticEvent
    });
    return {};
  };

  const addMovementEvent = async (item: MovementItem, input: AddMovementEventPayload): Promise<void> => {
    if (!user) return;
    const now = new Date().toISOString();
    const eventAt = input.event_at || now;

    if (navigator.onLine && item.id > 0) {
      try {
        await apiRequest<{ item: MovementItem; event: MovementEventItem }>(`/api/movements/${item.id}/events`, {
          method: "POST",
          body: JSON.stringify({ ...input, event_at: eventAt, expected_version: item.version })
        });
        await syncNow();
        return;
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }

    const nextStatus = input.status ?? item.status;
    const updatedLocal: MovementItem = {
      ...item,
      status: nextStatus,
      version: localNextVersion(item),
      updated_at: now,
      _pendingSync: true
    };
    const optimisticEvent: MovementEventItem = {
      id: nextTempId(),
      movement_id: item.id,
      event_type: input.status && input.status !== item.status ? "status_change" : "note",
      from_status: input.status && input.status !== item.status ? item.status : null,
      to_status: input.status && input.status !== item.status ? nextStatus : null,
      title:
        input.title?.trim() ||
        (input.status && input.status !== item.status
          ? `Etapa atualizada: ${MOVEMENT_STATUS_LABELS[nextStatus]}`
          : "Atualização registrada"),
      note: input.note?.trim() || "",
      event_at: eventAt,
      actor_id: user.id,
      actor_name: user.full_name,
      created_at: now
    };
    await offlineDb.movements.put(updatedLocal);
    await offlineDb.movementEvents.put(optimisticEvent);
    await applyLocalEquipmentCondition(updatedLocal.equipment_id, optimisticEquipmentCondition(updatedLocal), true);
    await queueMutation({
      type: "movement.add_event",
      ...(item.id > 0 ? { entity_id: item.id } : { client_uuid: item.client_uuid }),
      payload: { ...input, event_at: eventAt, ...(item.id > 0 ? { expected_version: item.version } : {}) },
      optimistic: { table: "movements", record: updatedLocal },
      optimisticEvent
    });
  };

  const returnMovement = async (item: MovementItem): Promise<void> => {
    await completeMovement(item, { outcome: "devolvido" });
  };

  return {
    createMovement,
    updateMovement,
    confirmMovement,
    completeMovement,
    addMovementEvent,
    returnMovement
  };
}
