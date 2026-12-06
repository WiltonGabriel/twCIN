import type { DatabaseSync } from "node:sqlite";

function createUniqueIndexIfClean(db: DatabaseSync, duplicateCheckSql: string, createSql: string): void {
  const dup = db.prepare(duplicateCheckSql).get() as { total?: number } | undefined;
  if (!dup || !dup.total) {
    db.exec(createSql);
  }
}

/**
 * Migração v7: índices de desempenho em consultas de auditoria/movimentações
 * e unicidade case-insensitive no SQLite (aplicada quando não há conflito legado).
 */
export function applyHardeningV7Migration(db: DatabaseSync): void {
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_audit_action_id ON audit_logs(action, id DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_user_id ON audit_logs(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_movements_patrimony_lower ON movements(LOWER(patrimony));
    CREATE INDEX IF NOT EXISTS idx_movements_origin_sector ON movements(origin_sector_id);
    CREATE INDEX IF NOT EXISTS idx_movements_dest_sector ON movements(destination_sector_id);
  `);

  createUniqueIndexIfClean(
    db,
    "SELECT 1 AS total FROM users GROUP BY LOWER(username) HAVING COUNT(*) > 1 LIMIT 1",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_nocase ON users(LOWER(username))"
  );
  createUniqueIndexIfClean(
    db,
    "SELECT 1 AS total FROM catalog_sectors GROUP BY LOWER(name) HAVING COUNT(*) > 1 LIMIT 1",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_sectors_name_nocase ON catalog_sectors(LOWER(name))"
  );
  createUniqueIndexIfClean(
    db,
    "SELECT 1 AS total FROM catalog_categories GROUP BY LOWER(name) HAVING COUNT(*) > 1 LIMIT 1",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_name_nocase ON catalog_categories(LOWER(name))"
  );
  createUniqueIndexIfClean(
    db,
    "SELECT 1 AS total FROM catalog_locations GROUP BY LOWER(name) HAVING COUNT(*) > 1 LIMIT 1",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_locations_name_nocase ON catalog_locations(LOWER(name))"
  );
  createUniqueIndexIfClean(
    db,
    "SELECT 1 AS total FROM catalog_equipments WHERE patrimony IS NOT NULL AND patrimony != '' GROUP BY LOWER(patrimony) HAVING COUNT(*) > 1 LIMIT 1",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_equip_patrimony_nocase ON catalog_equipments(LOWER(patrimony)) WHERE patrimony IS NOT NULL AND patrimony != ''"
  );
}
