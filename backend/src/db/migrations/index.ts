import type { DatabaseSync } from "node:sqlite";
import { applyBaselineSchema } from "./baseline.js";
import { addEquipmentOriginAndReceivedAtMigration, addUserRoleMigration } from "./v2v3.js";
import { addCategoriesCatalogMigration } from "./v4Categories.js";
import { migrateMovementsOperationalV2 } from "./v5Operational.js";
import { addUserPermissionsMigration } from "./v6Permissions.js";
import { applyHardeningV7Migration } from "./v7Hardening.js";

/**
 * Migrations versionadas. A versão 1 é o esquema-base (função idempotente que também
 * atualiza bancos antigos coluna a coluna). Mudanças futuras entram como novas versões
 * nesta lista — nunca editando uma versão já publicada. Cada uma roda uma única vez,
 * dentro de uma transação, e fica registrada em `schema_migrations`.
 */
const MIGRATIONS: Array<{ version: number; name: string; up: (db: DatabaseSync) => void }> = [
  { version: 1, name: "esquema-base", up: applyBaselineSchema },
  { version: 2, name: "perfis-usuario", up: addUserRoleMigration },
  { version: 3, name: "setor-origem-recebimento", up: addEquipmentOriginAndReceivedAtMigration },
  { version: 4, name: "catalogo-categorias", up: addCategoriesCatalogMigration },
  { version: 5, name: "movimentacoes-operacionais-v2", up: migrateMovementsOperationalV2 },
  { version: 6, name: "permissoes-acesso-usuario", up: addUserPermissionsMigration },
  { version: 7, name: "indices-e-integridade-v7", up: applyHardeningV7Migration }
];

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  applyBaselineSchema(db);

  const applied = new Set(
    (db.prepare("SELECT version FROM schema_migrations").all() as Array<{ version: number }>).map((r) => r.version)
  );
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    db.exec("BEGIN IMMEDIATE;");
    try {
      if (migration.version !== 1) migration.up(db);
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(
        migration.version,
        migration.name,
        new Date().toISOString()
      );
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    }
  }
}
