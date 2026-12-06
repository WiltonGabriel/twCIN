import { offlineDb } from "../../offline/db";
import { apiRequest, isNetworkError } from "../../services/api";
import type { CatalogCategory, CatalogNamedItem, CatalogSector } from "../../types";
import { nextTempId } from "./localStore";
import type { QueueMutationFn } from "./types";

async function createNamedCatalogItem<T extends CatalogNamedItem>(params: {
  existing: T[];
  endpoint: string;
  opType: "sector.create" | "category.create";
  table: "sectors" | "categories";
  payload: { name: string; is_default?: boolean };
  syncNow: () => Promise<void>;
  queueMutation: QueueMutationFn;
}): Promise<T> {
  const trimmed = params.payload.name.trim();
  const existingLocal = params.existing.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
  if (existingLocal) return existingLocal;

  if (navigator.onLine) {
    try {
      const res = await apiRequest<{ item: T }>(params.endpoint, {
        method: "POST",
        body: JSON.stringify({ name: trimmed, is_default: Boolean(params.payload.is_default) })
      });
      await params.syncNow();
      return res.item;
    } catch (err) {
      if (!isNetworkError(err)) throw err;
    }
  }

  const now = new Date().toISOString();
  const optimistic = {
    id: nextTempId(),
    name: trimmed,
    is_default: params.payload.is_default ? 1 : 0,
    active: 1,
    created_at: now,
    updated_at: now
  } as T;

  if (params.table === "sectors") {
    await offlineDb.sectors.put(optimistic);
    await params.queueMutation({
      type: "sector.create",
      payload: { name: trimmed, is_default: Boolean(params.payload.is_default) },
      optimistic: { table: "sectors", record: optimistic }
    });
  } else {
    await offlineDb.categories.put(optimistic);
    await params.queueMutation({
      type: "category.create",
      payload: { name: trimmed, is_default: Boolean(params.payload.is_default) },
      optimistic: { table: "categories", record: optimistic }
    });
  }
  return optimistic;
}

export function createSectorActions(params: {
  sectors: CatalogSector[];
  categories: CatalogCategory[];
  syncNow: () => Promise<void>;
  queueMutation: QueueMutationFn;
}) {
  const createSector = (payload: { name: string; is_default?: boolean }): Promise<CatalogSector> =>
    createNamedCatalogItem({
      existing: params.sectors,
      endpoint: "/api/catalogs/sectors",
      opType: "sector.create",
      table: "sectors",
      payload,
      syncNow: params.syncNow,
      queueMutation: params.queueMutation
    });

  const createCategory = (payload: { name: string; is_default?: boolean }): Promise<CatalogCategory> =>
    createNamedCatalogItem({
      existing: params.categories,
      endpoint: "/api/catalogs/categories",
      opType: "category.create",
      table: "categories",
      payload,
      syncNow: params.syncNow,
      queueMutation: params.queueMutation
    });

  return { createSector, createCategory };
}
