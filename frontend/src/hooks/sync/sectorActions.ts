import { offlineDb } from "../../offline/db";
import { apiRequest, isNetworkError } from "../../services/api";
import type { CatalogSector } from "../../types";
import { nextTempId } from "./localStore";
import type { QueueMutationFn } from "./types";

export function createSectorActions(params: {
  sectors: CatalogSector[];
  syncNow: () => Promise<void>;
  queueMutation: QueueMutationFn;
}) {
  const createSector = async (payload: { name: string; is_default?: boolean }): Promise<CatalogSector> => {
    const trimmed = payload.name.trim();
    const existingLocal = params.sectors.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
    if (existingLocal) return existingLocal;

    if (navigator.onLine) {
      try {
        const res = await apiRequest<{ item: CatalogSector }>("/api/catalogs/sectors", {
          method: "POST",
          body: JSON.stringify({ name: trimmed, is_default: Boolean(payload.is_default) })
        });
        await params.syncNow();
        return res.item;
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }

    const now = new Date().toISOString();
    const optimistic: CatalogSector = {
      id: nextTempId(),
      name: trimmed,
      is_default: payload.is_default ? 1 : 0,
      active: 1,
      created_at: now,
      updated_at: now
    };
    await offlineDb.sectors.put(optimistic);
    await params.queueMutation({
      type: "sector.create",
      payload: { name: trimmed, is_default: Boolean(payload.is_default) },
      optimistic: { table: "sectors", record: optimistic }
    });
    return optimistic;
  };

  return { createSector };
}
