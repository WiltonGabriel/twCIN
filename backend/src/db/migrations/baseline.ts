import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { ensureColumn } from "./helpers.js";

export function applyBaselineSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      role TEXT NOT NULL DEFAULT 'admin',
      permissions_json TEXT,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      token_version INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      password_changed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalog_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      is_default INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalog_equipments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_uuid TEXT,
      name TEXT NOT NULL,
      patrimony TEXT UNIQUE,
      category_id INTEGER REFERENCES catalog_categories(id) ON DELETE SET NULL,
      category TEXT NOT NULL DEFAULT '',
      ownership_type TEXT NOT NULL DEFAULT 'proprio_ti',
      condition_status TEXT NOT NULL DEFAULT 'disponivel',
      origin_sector_id INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL,
      origin TEXT NOT NULL DEFAULT '',
      received_from TEXT NOT NULL DEFAULT '',
      received_at TEXT,
      reason TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      version INTEGER NOT NULL DEFAULT 1,
      created_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_by_name TEXT NOT NULL DEFAULT '',
      updated_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_by_name TEXT NOT NULL DEFAULT '',
      owner_returned_at TEXT,
      owner_received_by TEXT NOT NULL DEFAULT '',
      owner_returned_by_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalog_sectors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      is_default INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalog_locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      sector_id INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_uuid TEXT NOT NULL UNIQUE,
      document_code TEXT NOT NULL UNIQUE,
      movement_type TEXT NOT NULL DEFAULT 'entrada',
      equipment_id INTEGER REFERENCES catalog_equipments(id) ON DELETE SET NULL,
      equipment_name TEXT NOT NULL,
      patrimony TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      serial_number TEXT NOT NULL DEFAULT '',
      origin_sector_id INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL,
      origin_name TEXT NOT NULL DEFAULT '',
      origin_location TEXT NOT NULL DEFAULT '',
      destination_sector_id INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL,
      destination_name TEXT NOT NULL DEFAULT '',
      destination_location TEXT NOT NULL DEFAULT '',
      department_sector_id INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL,
      department_name TEXT NOT NULL DEFAULT '',
      sector_id INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL,
      sector_name TEXT NOT NULL DEFAULT '',
      install_location TEXT NOT NULL DEFAULT '',
      contact_person TEXT NOT NULL DEFAULT '',
      received_by TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'recebido',
      is_permanent INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      out_at TEXT NOT NULL,
      due_at TEXT,
      scheduled_at TEXT,
      returned_at TEXT,
      completed_at TEXT,
      return_person TEXT NOT NULL DEFAULT '',
      return_destination TEXT NOT NULL DEFAULT '',
      parent_movement_id INTEGER REFERENCES movements(id) ON DELETE SET NULL,
      cancelled_at TEXT,
      cancel_reason TEXT NOT NULL DEFAULT '',
      registered_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      registered_by_name TEXT NOT NULL,
      returned_to_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      returned_to_name TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS movement_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      movement_id INTEGER NOT NULL REFERENCES movements(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      title TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      event_at TEXT NOT NULL,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      entity_id INTEGER,
      summary TEXT NOT NULL,
      before_json TEXT,
      after_json TEXT,
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_sessions (
      jti TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_movements_status ON movements(status, out_at DESC);
    CREATE INDEX IF NOT EXISTS idx_movements_equipment ON movements(equipment_id, out_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity, entity_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
  `);

  ensureColumn(db, "users", "permissions_json", "TEXT");
  ensureColumn(db, "users", "must_change_password", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "users", "token_version", "INTEGER NOT NULL DEFAULT 1");
  ensureColumn(db, "users", "last_login_at", "TEXT");
  ensureColumn(db, "users", "password_changed_at", "TEXT");

  ensureColumn(db, "catalog_equipments", "client_uuid", "TEXT");
  ensureColumn(db, "catalog_equipments", "category_id", "INTEGER REFERENCES catalog_categories(id) ON DELETE SET NULL");
  ensureColumn(db, "catalog_equipments", "ownership_type", "TEXT NOT NULL DEFAULT 'proprio_ti'");
  ensureColumn(db, "catalog_equipments", "condition_status", "TEXT NOT NULL DEFAULT 'disponivel'");
  ensureColumn(db, "catalog_equipments", "origin_sector_id", "INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL");
  ensureColumn(db, "catalog_equipments", "origin", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "catalog_equipments", "received_from", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "catalog_equipments", "received_at", "TEXT");
  ensureColumn(db, "catalog_equipments", "reason", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "catalog_equipments", "notes", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "catalog_equipments", "version", "INTEGER NOT NULL DEFAULT 1");
  ensureColumn(db, "catalog_equipments", "created_by_id", "INTEGER REFERENCES users(id) ON DELETE SET NULL");
  ensureColumn(db, "catalog_equipments", "created_by_name", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "catalog_equipments", "updated_by_id", "INTEGER REFERENCES users(id) ON DELETE SET NULL");
  ensureColumn(db, "catalog_equipments", "updated_by_name", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "catalog_equipments", "owner_returned_at", "TEXT");
  ensureColumn(db, "catalog_equipments", "owner_received_by", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "catalog_equipments", "owner_returned_by_name", "TEXT NOT NULL DEFAULT ''");

  ensureColumn(db, "movements", "due_at", "TEXT");
  ensureColumn(db, "movements", "category", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "serial_number", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "origin_sector_id", "INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL");
  ensureColumn(db, "movements", "origin_name", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "origin_location", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "destination_sector_id", "INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL");
  ensureColumn(db, "movements", "destination_name", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "destination_location", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "department_sector_id", "INTEGER REFERENCES catalog_sectors(id) ON DELETE SET NULL");
  ensureColumn(db, "movements", "department_name", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "contact_person", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "reason", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "is_permanent", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "movements", "scheduled_at", "TEXT");
  ensureColumn(db, "movements", "completed_at", "TEXT");
  ensureColumn(db, "movements", "return_person", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "return_destination", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "movements", "parent_movement_id", "INTEGER REFERENCES movements(id) ON DELETE SET NULL");
  ensureColumn(db, "movements", "cancelled_at", "TEXT");
  ensureColumn(db, "movements", "cancel_reason", "TEXT NOT NULL DEFAULT ''");

  const missingUuids = db
    .prepare("SELECT id FROM catalog_equipments WHERE client_uuid IS NULL OR client_uuid = ''")
    .all() as Array<{ id: number }>;
  const updateUuid = db.prepare("UPDATE catalog_equipments SET client_uuid = ? WHERE id = ?");
  for (const row of missingUuids) {
    updateUuid.run(crypto.randomUUID(), row.id);
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_equip_client_uuid ON catalog_equipments(client_uuid);
    CREATE INDEX IF NOT EXISTS idx_equip_condition ON catalog_equipments(condition_status, ownership_type);
    CREATE INDEX IF NOT EXISTS idx_equip_origin_sector ON catalog_equipments(origin_sector_id);
    CREATE INDEX IF NOT EXISTS idx_equip_category ON catalog_equipments(category_id);
    CREATE INDEX IF NOT EXISTS idx_movement_events_mov ON movement_events(movement_id, event_at ASC, id ASC);
    CREATE INDEX IF NOT EXISTS idx_movements_type_status ON movements(movement_type, status);
    CREATE INDEX IF NOT EXISTS idx_movements_scheduled ON movements(scheduled_at);
    CREATE INDEX IF NOT EXISTS idx_movements_due ON movements(due_at);
    CREATE INDEX IF NOT EXISTS idx_movements_department ON movements(department_sector_id, department_name);
    CREATE INDEX IF NOT EXISTS idx_movements_parent ON movements(parent_movement_id);
    CREATE INDEX IF NOT EXISTS idx_movements_patrimony_lower ON movements(LOWER(patrimony));
    CREATE INDEX IF NOT EXISTS idx_movements_origin_sector ON movements(origin_sector_id);
    CREATE INDEX IF NOT EXISTS idx_movements_dest_sector ON movements(destination_sector_id);
    CREATE INDEX IF NOT EXISTS idx_audit_action_id ON audit_logs(action, id DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_user_id ON audit_logs(user_id, id DESC);
  `);
}
