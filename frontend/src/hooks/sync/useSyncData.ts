import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FailedOpEntry, SyncQueueEntry } from "../../offline/db";
import {
  discardFailedOp,
  enqueueOfflineOperation,
  retryFailedOp,
  runSyncCycle
} from "../../offline/syncEngine";
import type {
  AuthUser,
  CatalogCategory,
  CatalogEquipment,
  CatalogLocation,
  CatalogSector,
  MovementEventItem,
  MovementItem,
  PublicSettings,
  SuggestionsPayload,
  TiUser
} from "../../types";
import { clearAllLocalData } from "../../offline/db";
import { createEquipmentActions } from "./equipmentActions";
import { readLocalSnapshot } from "./localStore";
import { createMovementActions } from "./movementActions";
import { createSectorActions } from "./sectorActions";

export function useSyncData(
  user: AuthUser | null,
  onSessionExpired: () => void,
  onSettingsSynced?: (settings: PublicSettings) => void
) {
  const [movements, setMovements] = useState<MovementItem[]>([]);
  const [movementEvents, setMovementEvents] = useState<MovementEventItem[]>([]);
  const [equipments, setEquipments] = useState<CatalogEquipment[]>([]);
  const [sectors, setSectors] = useState<CatalogSector[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [locations, setLocations] = useState<CatalogLocation[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [users, setUsers] = useState<TiUser[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionsPayload>({
    equipments: [],
    sectors: [],
    locations: [],
    people: [],
    categories: [],
    reasons: []
  });
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const justSyncedTimerRef = useRef<number | null>(null);

  const [failedOps, setFailedOps] = useState<FailedOpEntry[]>([]);
  const userIdRef = useRef<number | null>(user?.id ?? null);
  userIdRef.current = user?.id ?? null;

  const onSessionExpiredRef = useRef(onSessionExpired);
  const onSettingsSyncedRef = useRef(onSettingsSynced);
  useEffect(() => {
    onSessionExpiredRef.current = onSessionExpired;
    onSettingsSyncedRef.current = onSettingsSynced;
  });

  const loadFromLocalDb = useCallback(async () => {
    const userId = userIdRef.current;
    if (userId === null) return;
    const snap = await readLocalSnapshot(userId);
    onSettingsSyncedRef.current?.(snap.cachedSettings);
    setMovements(snap.movements);
    setMovementEvents(snap.movementEvents);
    setEquipments(snap.equipments);
    setSectors(snap.sectors);
    setCategories(snap.categories);
    setLocations(snap.locations);
    setUsers(snap.users);
    setSuggestions(snap.suggestions);
    setPendingCount(snap.pendingCount);
    setFailedOps(snap.failedOps);
    setLastSyncedAt(snap.lastSyncedAt);
  }, []);

  const syncNow = useCallback(
    async (options?: { manual?: boolean }) => {
      if (!user) return;
      const manual = Boolean(options?.manual);
      if (manual && justSyncedTimerRef.current) {
        window.clearTimeout(justSyncedTimerRef.current);
        justSyncedTimerRef.current = null;
      }
      if (manual) setJustSynced(false);
      setSyncing(true);
      try {
        const [result] = await Promise.all([
          runSyncCycle(user.id),
          manual ? new Promise((r) => window.setTimeout(r, 550)) : Promise.resolve()
        ]);
        if (result.authExpired) {
          onSessionExpiredRef.current();
          return;
        }
        if (result.failed > 0) {
          setSyncNotice(
            result.failed === 1
              ? "1 alteração feita offline não pôde ser aplicada. Revise em Configurações → Sincronização."
              : `${result.failed} alterações feitas offline não puderam ser aplicadas. Revise em Configurações → Sincronização.`
          );
        } else if (manual && navigator.onLine) {
          setJustSynced(true);
          justSyncedTimerRef.current = window.setTimeout(() => {
            setJustSynced(false);
            justSyncedTimerRef.current = null;
          }, 1800);
        }
        await loadFromLocalDb();
      } catch {
        await loadFromLocalDb();
      } finally {
        setSyncing(false);
      }
    },
    [user, loadFromLocalDb]
  );

  useEffect(() => {
    if (!user) return;
    void loadFromLocalDb().then(() => syncNow());

    const handleOnline = () => {
      setOnline(true);
      void syncNow();
    };
    const handleOffline = () => setOnline(false);
    const handleFocus = () => {
      if (navigator.onLine) void syncNow();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void syncNow();
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    const interval = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") {
        void syncNow();
      }
    }, 20000);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
      if (justSyncedTimerRef.current) {
        window.clearTimeout(justSyncedTimerRef.current);
      }
    };
  }, [user, loadFromLocalDb, syncNow]);

  const eventsByMovementId = useMemo(() => {
    const map = new Map<number, MovementEventItem[]>();
    for (const ev of movementEvents) {
      const list = map.get(ev.movement_id);
      if (list) list.push(ev);
      else map.set(ev.movement_id, [ev]);
    }
    return map;
  }, [movementEvents]);

  const queueMutation = async (
    entry: Omit<SyncQueueEntry, "id" | "op_id" | "created_at" | "user_id">
  ) => {
    if (!user) return;
    await enqueueOfflineOperation({ ...entry, user_id: user.id });
    await loadFromLocalDb();
  };

  const retryFailed = async (id: number, overwrite: boolean) => {
    await retryFailedOp(id, overwrite);
    await loadFromLocalDb();
    await syncNow();
  };

  const discardFailed = async (id: number) => {
    await discardFailedOp(id);
    await loadFromLocalDb();
  };

  const actionCtx = { user, syncNow, queueMutation };
  const equipmentActions = createEquipmentActions(actionCtx);
  const movementActions = createMovementActions(actionCtx);
  const sectorActions = createSectorActions({ sectors, categories, syncNow, queueMutation });

  const resetLocalCacheAndSync = useCallback(async () => {
    if (pendingCount > 0) {
      throw new Error("Sincronize as alterações pendentes antes de limpar o cache local.");
    }
    await clearAllLocalData();
    await loadFromLocalDb();
    await syncNow({ manual: true });
  }, [pendingCount, loadFromLocalDb, syncNow]);

  return {
    movements,
    movementEvents,
    eventsByMovementId,
    equipments,
    sectors,
    categories,
    locations,
    users,
    suggestions,
    online,
    pendingCount,
    failedOps,
    lastSyncedAt,
    resetLocalCacheAndSync,
    retryFailed,
    discardFailed,
    syncing,
    justSynced,
    syncNotice,
    clearSyncNotice: () => setSyncNotice(null),
    syncNow,
    ...equipmentActions,
    ...movementActions,
    ...sectorActions
  };
}
