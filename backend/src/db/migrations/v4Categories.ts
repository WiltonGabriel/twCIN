import type { DatabaseSync } from "node:sqlite";
import { ensureColumn } from "./helpers.js";

/**
 * Migração v4 (originária da v1.1.0): cria vínculo `category_id` e popula `catalog_categories`
 * com as categorias já utilizadas nos equipamentos cadastrados.
 */
export function addCategoriesCatalogMigration(db: DatabaseSync): void {
  ensureColumn(
    db,
    "catalog_equipments",
    "category_id",
    "INTEGER REFERENCES catalog_categories(id) ON DELETE SET NULL"
  );

  const now = new Date().toISOString();
  const rows = db
    .prepare("SELECT DISTINCT TRIM(category) AS name FROM catalog_equipments WHERE TRIM(category) != ''")
    .all() as Array<{ name: string }>;

  const seen = new Set<string>();
  const insertCat = db.prepare(`
    INSERT OR IGNORE INTO catalog_categories (name, is_default, active, created_at, updated_at)
    VALUES (?, 0, 1, ?, ?)
  `);
  for (const row of rows) {
    const key = row.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    insertCat.run(row.name, now, now);
  }

  db.exec(`
    UPDATE catalog_equipments
    SET category_id = (
      SELECT c.id
      FROM catalog_categories c
      WHERE LOWER(TRIM(c.name)) = LOWER(TRIM(catalog_equipments.category))
      LIMIT 1
    )
    WHERE category_id IS NULL
      AND TRIM(category) != '';

    CREATE INDEX IF NOT EXISTS idx_equip_category ON catalog_equipments(category_id);
  `);
}
