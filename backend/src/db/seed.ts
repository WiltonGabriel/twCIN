import type { DatabaseSync } from "node:sqlite";
import type { EnvConfig } from "../config/env.js";
import { writeAuditLog } from "../security/audit.js";
import { hashPassword } from "../security/password.js";
import { FULL_PERMISSIONS, serializeUserPermissions } from "../security/permissions.js";
import { withTransaction } from "./connection.js";
import { DEFAULT_ENTRY_TERM_TEXT, DEFAULT_LOAN_TERM_TEXT } from "../services/settings.service.js";

export function seedInitialData(db: DatabaseSync, env: EnvConfig): void {
  const now = new Date().toISOString();

  withTransaction(db, () => {
    const insertSetting = db.prepare(`
      INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
    `);
    insertSetting.run("app_name", "twCIN", now);
    insertSetting.run("org_name", "Setor de TI", now);
    insertSetting.run("org_subtitle", "", now);
    insertSetting.run("org_document", "", now);
    insertSetting.run("org_address", "", now);
    insertSetting.run("org_contact", "", now);
    insertSetting.run("loan_term_text", DEFAULT_LOAN_TERM_TEXT, now);
    insertSetting.run("entry_term_text", DEFAULT_ENTRY_TERM_TEXT, now);
    insertSetting.run("loan_term_footer", "", now);
    insertSetting.run("logo_data_url", "", now);
    insertSetting.run("loan_default_days", "7", now);
    insertSetting.run("due_alert_days", "2", now);
    insertSetting.run("theme_preset", "cin", now);
    insertSetting.run("brand_color", "#002d6b", now);
    insertSetting.run("accent_color", "#c81018", now);
    insertSetting.run("bg_color", "", now);
    insertSetting.run("bg_image_data_url", "", now);
    insertSetting.run("bg_overlay_opacity", "85", now);

    if (env.seedAdminUsername && env.seedAdminPassword) {
      const userCountRow = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
      if (userCountRow.count === 0) {
        db.prepare(`
          INSERT INTO users (
            full_name, username, password_hash, active, role, permissions_json, must_change_password, token_version, created_at, updated_at
          ) VALUES (?, ?, ?, 1, 'admin', ?, 1, 1, ?, ?)
        `).run(
          env.seedAdminName || env.seedAdminUsername,
          env.seedAdminUsername.toLowerCase(),
          hashPassword(env.seedAdminPassword),
          serializeUserPermissions(FULL_PERMISSIONS),
          now,
          now
        );
      }
    }
  });
}

/**
 * Permite redefinir a senha do usuário principal (`admin`, ou o primeiro usuário cadastrado)
 * definindo `ADMIN_RESET_PASSWORD` no arquivo `.env` / variáveis do servidor e reiniciando.
 */
export function applyAdminPasswordReset(db: DatabaseSync, env: EnvConfig): void {
  const nextPassword = env.adminResetPassword;
  if (!nextPassword) return;

  if (nextPassword.length < 8) {
    console.warn("[twCIN] AVISO: ADMIN_RESET_PASSWORD ignorada — a senha deve ter no mínimo 8 caracteres.");
    return;
  }

  const target = (db
    .prepare("SELECT id, username, full_name FROM users WHERE LOWER(username) = 'admin' LIMIT 1")
    .get() ||
    db.prepare("SELECT id, username, full_name FROM users ORDER BY id ASC LIMIT 1").get()) as
    | { id: number; username: string; full_name: string }
    | undefined;

  if (!target) return;

  const now = new Date().toISOString();
  withTransaction(db, () => {
    db.prepare(`
      UPDATE users
      SET password_hash = ?,
          active = 1,
          must_change_password = 1,
          token_version = token_version + 1,
          password_changed_at = ?,
          updated_at = ?
      WHERE id = ?
    `).run(hashPassword(nextPassword), now, now, target.id);

    writeAuditLog(db, {
      userId: target.id,
      userName: target.full_name,
      action: "PASSWORD_CHANGE",
      entity: "user",
      entityId: target.id,
      summary: `Senha de @${target.username} redefinida via arquivo de configuração (ADMIN_RESET_PASSWORD)`,
      ipAddress: "local-config"
    });
  });

  console.info(
    `[twCIN] Senha do usuário @${target.username} redefinida via ADMIN_RESET_PASSWORD. Remova essa variável do .env após entrar.`
  );
}
