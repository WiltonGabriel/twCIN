import Dexie, { type Table } from "dexie";
import type {
  AuthUser,
  CatalogCategory,
  CatalogEquipment,
  CatalogLocation,
  CatalogSector,
  EquipmentCondition,
  MovementEventItem,
  MovementItem,
  PublicSettings,
  SuggestionsPayload,
  TiUser
} from "../types";

export type SyncOperationType =
  | "equipment.create"
  | "equipment.update"
  | "equipment.return_to_owner"
  | "movement.create"
  | "movement.update"
  | "movement.return"
  | "movement.confirm"
  | "movement.complete"
  | "movement.add_event"
  | "sector.create"
  | "category.create";

export type OptimisticRecord =
  | { table: "movements"; record: MovementItem }
  | { table: "equipments"; record: CatalogEquipment }
  | { table: "sectors"; record: CatalogSector }
  | { table: "categories"; record: CatalogCategory };

export interface SyncQueueEntry {
  id?: number;
  op_id: string;
  type: SyncOperationType;
  entity_id?: number;
  client_uuid?: string;
  payload: Record<string, unknown>;
  created_at: string;
  user_id?: number;
  optimistic?: OptimisticRecord;
  optimisticEvent?: MovementEventItem;
}

export interface FailedOpEntry extends Omit<SyncQueueEntry, "id"> {
  id?: number;
  failed_at: string;
  status: "conflict" | "error";
  error: string;
  server_record?: unknown;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

class TwCinOfflineDb extends Dexie {
  movements!: Table<MovementItem, string>;
  movementEvents!: Table<MovementEventItem, number>;
  equipments!: Table<CatalogEquipment, string>;
  sectors!: Table<CatalogSector, number>;
  categories!: Table<CatalogCategory, number>;
  locations!: Table<CatalogLocation, number>;
  users!: Table<TiUser, number>;
  syncQueue!: Table<SyncQueueEntry, number>;
  failedOps!: Table<FailedOpEntry, number>;
  meta!: Table<MetaEntry, string>;

  constructor() {
    super("twcin_offline_v2");
    this.version(1).stores({
      movements: "client_uuid, id, status, out_at",
      equipments: "client_uuid, id, name, patrimony, ownership_type, condition_status",
      sectors: "id, name, is_default",
      locations: "id, name",
      users: "id, username",
      syncQueue: "++id, op_id, type, created_at",
      meta: "key"
    });
    this.version(2).stores({
      syncQueue: "++id, op_id, type, created_at, user_id",
      failedOps: "++id, op_id, user_id, failed_at"
    });
    this.version(3).stores({
      categories: "id, name, is_default"
    });
    this.version(4).stores({
      movements: "client_uuid, id, movement_type, status, out_at, scheduled_at, due_at",
      movementEvents: "id, movement_id, event_at"
    });
  }
}

export const offlineDb = new TwCinOfflineDb();

export function belongsTo(entry: { user_id?: number }, userId: number): boolean {
  return entry.user_id === undefined || entry.user_id === userId;
}

export async function saveCachedUser(user: AuthUser | null): Promise<void> {
  if (!user) {
    await offlineDb.meta.delete("currentUser");
    return;
  }
  await offlineDb.meta.put({ key: "currentUser", value: user });
}

export async function getCachedUser(): Promise<AuthUser | null> {
  const row = await offlineDb.meta.get("currentUser");
  return (row?.value as AuthUser | undefined) ?? null;
}

export async function saveCachedSettings(settings: PublicSettings): Promise<void> {
  await offlineDb.meta.put({ key: "settings", value: settings });
}

export async function getCachedSettings(): Promise<PublicSettings> {
  const row = await offlineDb.meta.get("settings");
  return (
    (row?.value as PublicSettings | undefined) ?? {
      app_name: "twCIN",
      org_name: "Setor de TI",
      org_subtitle: "",
      org_document: "",
      org_contact: "",
      loan_term_footer: "",
      logo_data_url: "",
      loan_default_days: 7
    }
  );
}

export async function saveCachedSuggestions(suggestions: SuggestionsPayload): Promise<void> {
  await offlineDb.meta.put({ key: "suggestions", value: suggestions });
}

export async function getCachedSuggestions(): Promise<SuggestionsPayload> {
  const row = await offlineDb.meta.get("suggestions");
  const raw = row?.value as Partial<SuggestionsPayload> | undefined;
  return {
    equipments: raw?.equipments ?? [],
    sectors: raw?.sectors ?? [],
    categories: raw?.categories ?? [],
    locations: raw?.locations ?? [],
    people: raw?.people ?? [],
    reasons: raw?.reasons ?? []
  };
}

export async function clearLocalDataForLogout(userId: number): Promise<void> {
  await offlineDb.transaction(
    "rw",
    [
      offlineDb.movements,
      offlineDb.movementEvents,
      offlineDb.equipments,
      offlineDb.sectors,
      offlineDb.categories,
      offlineDb.locations,
      offlineDb.users,
      offlineDb.syncQueue,
      offlineDb.failedOps,
      offlineDb.meta
    ],
    async () => {
      await Promise.all([
        offlineDb.movements.clear(),
        offlineDb.movementEvents.clear(),
        offlineDb.equipments.clear(),
        offlineDb.sectors.clear(),
        offlineDb.categories.clear(),
        offlineDb.locations.clear(),
        offlineDb.users.clear(),
        offlineDb.meta.delete("suggestions"),
        offlineDb.meta.delete("lastSyncAt"),
        offlineDb.meta.delete("currentUser")
      ]);
      const ownQueue = (await offlineDb.syncQueue.toArray()).filter((q) => belongsTo(q, userId));
      await offlineDb.syncQueue.bulkDelete(ownQueue.map((q) => q.id!).filter((id) => id !== undefined));
      const ownFailed = (await offlineDb.failedOps.toArray()).filter((f) => belongsTo(f, userId));
      await offlineDb.failedOps.bulkDelete(ownFailed.map((f) => f.id!).filter((id) => id !== undefined));
    }
  );
}

export async function clearAllLocalData(): Promise<void> {
  await offlineDb.transaction(
    "rw",
    [
      offlineDb.movements,
      offlineDb.movementEvents,
      offlineDb.equipments,
      offlineDb.sectors,
      offlineDb.categories,
      offlineDb.locations,
      offlineDb.users,
      offlineDb.syncQueue,
      offlineDb.failedOps,
      offlineDb.meta
    ],
    async () => {
      await Promise.all([
        offlineDb.movements.clear(),
        offlineDb.movementEvents.clear(),
        offlineDb.equipments.clear(),
        offlineDb.sectors.clear(),
        offlineDb.categories.clear(),
        offlineDb.locations.clear(),
        offlineDb.users.clear(),
        offlineDb.syncQueue.clear(),
        offlineDb.failedOps.clear(),
        offlineDb.meta.delete("suggestions"),
        offlineDb.meta.delete("lastSyncAt")
      ]);
    }
  );
}

export async function applyLocalEquipmentCondition(
  equipmentId: number | null | undefined,
  nextCondition: EquipmentCondition | null,
  bumpVersion: boolean
): Promise<void> {
  if (!equipmentId || !nextCondition) return;
  const eq = await offlineDb.equipments.where("id").equals(equipmentId).first();
  if (!eq || eq.condition_status === nextCondition) return;
  await offlineDb.equipments.put({
    ...eq,
    condition_status: nextCondition,
    version: bumpVersion && eq.id > 0 ? eq.version + 1 : eq.version,
    updated_at: new Date().toISOString(),
    _pendingSync: true
  });
}
