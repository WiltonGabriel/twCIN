import type { DatabaseSync } from "node:sqlite";
import { ensureColumn } from "./helpers.js";

export function addUserRoleMigration(db: DatabaseSync): void {
  ensureColumn(db, "users", "role", "TEXT NOT NULL DEFAULT 'admin'");
}

export function addEquipmentOriginAndReceivedAtMigration(db: DatabaseSync): void {
  ensureColumn(db, "catalog_equipments", "origin_sector_id", "INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL");
  ensureColumn(db, "catalog_equipments", "received_at", "TEXT");

  db.exec(`
    UPDATE catalog_equipments
    SET received_at = created_at
    WHERE received_at IS NULL;

    UPDATE catalog_equipments
    SET origin_sector_id = (
      SELECT s.id
      FROM catalog_sectors s
      WHERE LOWER(TRIM(s.name)) = LOWER(TRIM(catalog_equipments.origin))
         OR (TRIM(catalog_equipments.origin) = '' AND LOWER(TRIM(s.name)) = LOWER(TRIM(catalog_equipments.received_from)))
      LIMIT 1
    )
    WHERE origin_sector_id IS NULL
      AND (TRIM(origin) != '' OR TRIM(received_from) != '');

    CREATE INDEX IF NOT EXISTS idx_equip_origin_sector ON catalog_equipments(origin_sector_id);
  `);
}
