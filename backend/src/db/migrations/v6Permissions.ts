import type { DatabaseSync } from "node:sqlite";
import { ensureColumn } from "./helpers.js";

/**
 * Migração v6: adiciona coluna `permissions_json` em `users` e preenche permissões
 * padrão coerentes para contas já existentes no banco.
 */
export function addUserPermissionsMigration(db: DatabaseSync): void {
  ensureColumn(db, "users", "permissions_json", "TEXT");

  const full = JSON.stringify({
    painel: true,
    movimentacoes: true,
    calendario: true,
    inventario: true,
    cadastros: true,
    equipe: true,
    auditoria: true,
    instituicao: true,
    backup: true
  });

  const tecnico = JSON.stringify({
    painel: true,
    movimentacoes: true,
    calendario: true,
    inventario: true,
    cadastros: true,
    equipe: false,
    auditoria: false,
    instituicao: false,
    backup: false
  });

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users
    SET permissions_json = CASE
      WHEN LOWER(username) = 'admin' OR role = 'admin' THEN ?
      ELSE ?
    END,
    updated_at = ?
    WHERE permissions_json IS NULL OR TRIM(permissions_json) = ''
  `).run(full, tecnico, now);
}
