import {
  getCachedSettings,
  getCachedSuggestions,
  offlineDb
} from "../../offline/db";
import { getPendingSyncCount, listFailedOps } from "../../offline/syncEngine";
import type {
  EquipmentCondition,
  MovementItem,
  MovementStatus,
  MovementType
} from "../../types";
import { CLOSED_STATUSES } from "../../types/labels";

export function localNextVersion(item: { id: number; version: number }): number {
  return item.id > 0 ? item.version + 1 : item.version;
}

let lastTempId = 0;
export function nextTempId(): number {
  const now = -Date.now();
  lastTempId = now < lastTempId ? now : lastTempId - 1;
  return lastTempId;
}

export async function resolveOfflineEquipmentPayload(
  equipmentId: number | null | undefined
): Promise<{ equipment_id?: number | null; equipment_client_uuid?: string | null }> {
  if (equipmentId === undefined) return {};
  if (equipmentId === null || equipmentId > 0) return { equipment_id: equipmentId };
  const localEq = await offlineDb.equipments.where("id").equals(equipmentId).first();
  return {
    equipment_id: null,
    equipment_client_uuid: localEq?.client_uuid ?? null
  };
}

export function defaultOptimisticStatus(type: MovementType, requested?: MovementStatus): MovementStatus {
  if (requested === "agendado") return "agendado";
  if (requested && !CLOSED_STATUSES.includes(requested)) return requested;
  if (type === "entrada") return "recebido";
  if (type === "saida") return "em_uso";
  return requested === "em_andamento" ? "em_andamento" : "concluido";
}

export function optimisticEquipmentCondition(mov: MovementItem): EquipmentCondition | null {
  if (mov.status === "agendado" || mov.status === "cancelado") return null;
  if (mov.movement_type === "saida") {
    if (mov.status === "em_uso") return mov.is_permanent ? "em_uso" : "emprestado";
    if (mov.status === "devolvido" || mov.status === "concluido") return "disponivel";
    return null;
  }
  if (mov.movement_type === "entrada") {
    if (mov.status === "recebido" || mov.status === "em_analise") return "avaliacao";
    if (mov.status === "em_manutencao" || mov.status === "aguardando") return "manutencao";
    if (mov.status === "pronto" || mov.status === "concluido" || mov.status === "devolvido") return "disponivel";
  }
  return null;
}

export async function readLocalSnapshot(userId: number) {
  const [m, ev, eq, sec, cat, loc, usr, sug, cachedSettings, pend, failed, lastSyncRow] = await Promise.all([
    offlineDb.movements.toArray(),
    offlineDb.movementEvents.toArray(),
    offlineDb.equipments.toArray(),
    offlineDb.sectors.toArray(),
    offlineDb.categories.toArray(),
    offlineDb.locations.toArray(),
    offlineDb.users.toArray(),
    getCachedSuggestions(),
    getCachedSettings(),
    getPendingSyncCount(userId),
    listFailedOps(userId),
    offlineDb.meta.get("lastSyncAt")
  ]);

  m.sort((x, y) => y.out_at.localeCompare(x.out_at) || y.id - x.id);
  ev.sort((x, y) => x.event_at.localeCompare(y.event_at) || x.id - y.id);
  eq.sort((x, y) => y.updated_at.localeCompare(x.updated_at));
  const sortNamed = <T extends { is_default: number; name: string }>(arr: T[]) =>
    arr.sort((x, y) => {
      if (x.is_default !== y.is_default) return y.is_default - x.is_default;
      return x.name.localeCompare(y.name, "pt-BR");
    });
  sortNamed(sec);
  sortNamed(cat);
  loc.sort((x, y) => x.name.localeCompare(y.name, "pt-BR"));

  return {
    movements: m,
    movementEvents: ev,
    equipments: eq,
    sectors: sec,
    categories: cat,
    locations: loc,
    users: usr,
    suggestions: sug,
    cachedSettings,
    pendingCount: pend,
    failedOps: failed,
    lastSyncedAt: typeof lastSyncRow?.value === "string" ? lastSyncRow.value : null
  };
}
