import type { DatabaseSync } from "node:sqlite";
import type { AuthUser } from "../../security/auth.js";
import { BadRequestError } from "../errors.js";
import { createNamedCatalog, deleteNamedCatalog, listNamedCatalog, updateNamedCatalog, type NamedCatalogSpec } from "./namedCatalog.js";
import type { CatalogSectorRow } from "./types.js";

const SECTOR_CATALOG: NamedCatalogSpec = {
  table: "catalog_sectors",
  entity: "catalog_sector",
  label: "Setor",
  alreadyExistsError: "Este setor já está cadastrado.",
  notFoundError: "Setor não encontrado.",
  duplicateRenameError: "Já existe outro setor com este nome."
};

export function assertSectorExists(db: DatabaseSync, sectorId: number | null | undefined): void {
  if (sectorId === null || sectorId === undefined) return;
  if (!db.prepare("SELECT id FROM catalog_sectors WHERE id = ?").get(sectorId)) {
    throw new BadRequestError("Setor informado não existe.");
  }
}

export function listCatalogSectors(db: DatabaseSync, includeInactive = false): CatalogSectorRow[] {
  return listNamedCatalog(db, SECTOR_CATALOG, includeInactive);
}

export function createCatalogSector(
  db: DatabaseSync,
  input: { name: string; is_default?: boolean },
  actor: AuthUser,
  ipAddress: string
): CatalogSectorRow {
  return createNamedCatalog(db, SECTOR_CATALOG, input, actor, ipAddress);
}

export function updateCatalogSector(
  db: DatabaseSync,
  id: number,
  input: { name?: string; is_default?: boolean; active?: boolean },
  actor: AuthUser,
  ipAddress: string
): CatalogSectorRow {
  return updateNamedCatalog(db, SECTOR_CATALOG, id, input, actor, ipAddress);
}

export function deleteCatalogSector(
  db: DatabaseSync,
  id: number,
  actor: AuthUser,
  ipAddress: string
): void {
  deleteNamedCatalog(db, SECTOR_CATALOG, id, actor, ipAddress);
}
