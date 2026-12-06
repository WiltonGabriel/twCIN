import { offlineDb } from "../../offline/db";
import { apiRequest, isNetworkError } from "../../services/api";
import type { CatalogEquipment } from "../../types";
import { localNextVersion, nextTempId } from "./localStore";
import type {
  CreateEquipmentPayload,
  ReturnEquipmentPayload,
  SyncActionContext,
  UpdateEquipmentPayload
} from "./types";

export function createEquipmentActions({ user, syncNow, queueMutation }: SyncActionContext) {
  const createEquipment = async (payload: CreateEquipmentPayload): Promise<void> => {
    if (!user) return;
    const client_uuid = crypto.randomUUID();
    const now = new Date().toISOString();
    const safeOriginSectorId =
      payload.origin_sector_id && payload.origin_sector_id > 0 ? payload.origin_sector_id : null;
    const wirePayload = { ...payload, origin_sector_id: safeOriginSectorId, client_uuid };

    if (navigator.onLine) {
      try {
        await apiRequest<{ item: CatalogEquipment }>("/api/catalogs/equipments", {
          method: "POST",
          body: JSON.stringify(wirePayload)
        });
        await syncNow();
        return;
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }

    const optimistic: CatalogEquipment = {
      id: nextTempId(),
      client_uuid,
      name: payload.name.trim(),
      patrimony: payload.patrimony?.trim() || null,
      category: payload.category?.trim() || "",
      ownership_type: payload.ownership_type,
      condition_status: payload.condition_status,
      origin_sector_id: safeOriginSectorId,
      origin: payload.origin?.trim() || "",
      received_from: payload.received_from?.trim() || "",
      received_at: payload.received_at ?? now,
      reason: payload.reason?.trim() || "",
      notes: payload.notes?.trim() || "",
      active: 1,
      version: 1,
      created_by_id: user.id,
      created_by_name: user.full_name,
      updated_by_id: user.id,
      updated_by_name: user.full_name,
      created_at: now,
      updated_at: now,
      _pendingSync: true
    };
    await offlineDb.equipments.put(optimistic);
    await queueMutation({
      type: "equipment.create",
      client_uuid,
      payload: { ...wirePayload, received_at: payload.received_at ?? now },
      optimistic: { table: "equipments", record: optimistic }
    });
  };

  const updateEquipment = async (item: CatalogEquipment, patch: UpdateEquipmentPayload): Promise<void> => {
    if (!user) return;
    const now = new Date().toISOString();
    const wirePatch =
      patch.origin_sector_id !== undefined
        ? {
            ...patch,
            origin_sector_id: patch.origin_sector_id && patch.origin_sector_id > 0 ? patch.origin_sector_id : null
          }
        : patch;

    if (navigator.onLine && item.id > 0) {
      try {
        await apiRequest<{ item: CatalogEquipment }>(`/api/catalogs/equipments/${item.id}`, {
          method: "PATCH",
          body: JSON.stringify({ ...wirePatch, expected_version: item.version })
        });
        await syncNow();
        return;
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }

    const updatedLocal: CatalogEquipment = {
      ...item,
      ...wirePatch,
      patrimony: patch.patrimony !== undefined ? patch.patrimony.trim() || null : item.patrimony,
      active: patch.active !== undefined ? (patch.active ? 1 : 0) : item.active,
      version: localNextVersion(item),
      updated_by_id: user.id,
      updated_by_name: user.full_name,
      updated_at: now,
      _pendingSync: true
    };
    await offlineDb.equipments.put(updatedLocal);
    await queueMutation({
      type: "equipment.update",
      ...(item.id > 0 ? { entity_id: item.id } : { client_uuid: item.client_uuid }),
      payload: { ...wirePatch, ...(item.id > 0 ? { expected_version: item.version } : {}) },
      optimistic: { table: "equipments", record: updatedLocal }
    });
  };

  const returnEquipmentToOwner = async (
    item: CatalogEquipment,
    input: ReturnEquipmentPayload
  ): Promise<void> => {
    if (!user) return;
    const now = new Date().toISOString();
    const returnedAt = input.returned_at || now;
    const mergedNotes = input.notes?.trim()
      ? [item.notes, `Devolução ao dono: ${input.notes.trim()}`].filter(Boolean).join("\n")
      : item.notes;

    if (navigator.onLine && item.id > 0) {
      try {
        await apiRequest<{ item: CatalogEquipment }>(`/api/catalogs/equipments/${item.id}/return-to-owner`, {
          method: "POST",
          body: JSON.stringify({ ...input, returned_at: returnedAt, expected_version: item.version })
        });
        await syncNow();
        return;
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }

    const updatedLocal: CatalogEquipment = {
      ...item,
      condition_status: "devolvido_dono",
      active: 0,
      owner_returned_at: returnedAt,
      owner_received_by: input.received_by.trim(),
      owner_returned_by_name: user.full_name,
      notes: mergedNotes,
      version: localNextVersion(item),
      updated_at: now,
      _pendingSync: true
    };
    await offlineDb.equipments.put(updatedLocal);
    await queueMutation({
      type: "equipment.return_to_owner",
      ...(item.id > 0 ? { entity_id: item.id } : { client_uuid: item.client_uuid }),
      payload: { ...input, returned_at: returnedAt, ...(item.id > 0 ? { expected_version: item.version } : {}) },
      optimistic: { table: "equipments", record: updatedLocal }
    });
  };

  return { createEquipment, updateEquipment, returnEquipmentToOwner };
}
