import type { DatabaseSync } from "node:sqlite";
import type { AuthUser } from "../../security/auth.js";
import { createNamedCatalog, deleteNamedCatalog, listNamedCatalog, updateNamedCatalog, type NamedCatalogSpec } from "./namedCatalog.js";
import type { CatalogCategoryRow } from "./types.js";

const CATEGORY_CATALOG: NamedCatalogSpec = {
  table: "catalog_categories",
  entity: "catalog_category",
  label: "Categoria",
  alreadyExistsError: "Esta categoria já está cadastrada.",
  notFoundError: "Categoria não encontrada.",
  duplicateRenameError: "Já existe outra categoria com este nome.",
  onSyncEquipmentLinks: (db, id, name) => {
    db.prepare("UPDATE catalog_equipments SET category = ? WHERE category_id = ?").run(name, id);
    db.prepare(
      "UPDATE catalog_equipments SET category_id = ?, category = ? WHERE category_id IS NULL AND LOWER(TRIM(category)) = LOWER(?)"
    ).run(id, name, name);
  }
};

export function listCatalogCategories(db: DatabaseSync, includeInactive = false): CatalogCategoryRow[] {
  return listNamedCatalog(db, CATEGORY_CATALOG, includeInactive);
}

export function createCatalogCategory(
  db: DatabaseSync,
  input: { name: string; is_default?: boolean },
  actor: AuthUser,
  ipAddress: string
): CatalogCategoryRow {
  return createNamedCatalog(db, CATEGORY_CATALOG, input, actor, ipAddress);
}

export function updateCatalogCategory(
  db: DatabaseSync,
  id: number,
  input: { name?: string; is_default?: boolean; active?: boolean },
  actor: AuthUser,
  ipAddress: string
): CatalogCategoryRow {
  return updateNamedCatalog(db, CATEGORY_CATALOG, id, input, actor, ipAddress);
}

export function deleteCatalogCategory(
  db: DatabaseSync,
  id: number,
  actor: AuthUser,
  ipAddress: string
): void {
  deleteNamedCatalog(db, CATEGORY_CATALOG, id, actor, ipAddress);
}
