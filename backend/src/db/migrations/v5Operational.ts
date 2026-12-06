import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { ensureColumn } from "./helpers.js";

export function migrateMovementsOperationalV2(db: DatabaseSync): void {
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

  db.exec(`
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

    UPDATE movements
    SET
      is_permanent = CASE WHEN movement_type = 'instalacao_fixa' THEN 1 ELSE is_permanent END,
      movement_type = CASE
        WHEN movement_type IN ('emprestimo', 'instalacao_fixa') THEN 'saida'
        ELSE movement_type
      END,
      status = CASE
        WHEN status IN ('ativo', 'fixo') THEN 'em_uso'
        ELSE status
      END,
      origin_name = CASE
        WHEN TRIM(origin_name) = '' THEN 'Setor de TI'
        ELSE origin_name
      END,
      destination_sector_id = COALESCE(destination_sector_id, sector_id),
      destination_name = CASE
        WHEN TRIM(destination_name) = '' THEN sector_name
        ELSE destination_name
      END,
      destination_location = CASE
        WHEN TRIM(destination_location) = '' THEN install_location
        ELSE destination_location
      END,
      department_sector_id = COALESCE(department_sector_id, sector_id),
      department_name = CASE
        WHEN TRIM(department_name) = '' THEN sector_name
        ELSE department_name
      END,
      contact_person = CASE
        WHEN TRIM(contact_person) = '' THEN received_by
        ELSE contact_person
      END,
      completed_at = COALESCE(completed_at, returned_at),
      reason = CASE
        WHEN TRIM(reason) = '' AND movement_type = 'instalacao_fixa' THEN 'Instalação fixa'
        WHEN TRIM(reason) = '' THEN 'Empréstimo'
        ELSE reason
      END
    WHERE movement_type IN ('emprestimo', 'instalacao_fixa')
       OR status IN ('ativo', 'fixo')
       OR TRIM(department_name) = ''
       OR TRIM(destination_name) = '';
  `);

  const legacyMovements = db
    .prepare(
      `SELECT m.* FROM movements m
       WHERE NOT EXISTS (SELECT 1 FROM movement_events e WHERE e.movement_id = m.id)`
    )
    .all() as Array<{
    id: number;
    movement_type: string;
    status: string;
    is_permanent: number;
    origin_name: string;
    destination_name: string;
    reason: string;
    notes: string;
    out_at: string;
    returned_at: string | null;
    registered_by_id: number | null;
    registered_by_name: string;
    returned_to_id: number | null;
    returned_to_name: string | null;
    created_at: string;
  }>;

  const insertEvent = db.prepare(`
    INSERT INTO movement_events (
      movement_id, event_type, from_status, to_status, title, note, event_at, actor_id, actor_name, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const m of legacyMovements) {
    const initialStatus = m.status === "devolvido" ? "em_uso" : m.status;
    insertEvent.run(
      m.id,
      "created",
      null,
      initialStatus,
      m.is_permanent ? "Instalação fixa registrada" : "Saída registrada",
      m.reason || m.notes || "",
      m.out_at,
      m.registered_by_id,
      m.registered_by_name || "TI",
      m.created_at
    );
    if (m.status === "devolvido" && m.returned_at) {
      insertEvent.run(
        m.id,
        "returned",
        "em_uso",
        "devolvido",
        "Devolvido ao TI",
        "",
        m.returned_at,
        m.returned_to_id,
        m.returned_to_name || m.registered_by_name || "TI",
        m.returned_at
      );
    }
  }

  // Migra itens de terceiros cadastrados no modelo antigo para movimentações de entrada no TI.
  const thirdPartyRows = db
    .prepare(
      `SELECT e.* FROM catalog_equipments e
       WHERE e.ownership_type = 'terceiro'
         AND NOT EXISTS (
           SELECT 1 FROM movements m WHERE m.equipment_id = e.id AND m.movement_type = 'entrada'
         )`
    )
    .all() as Array<{
    id: number;
    name: string;
    patrimony: string | null;
    category: string;
    condition_status: string;
    origin_sector_id: number | null;
    origin: string;
    received_from: string;
    received_at: string | null;
    reason: string;
    notes: string;
    created_by_id: number | null;
    created_by_name: string;
    owner_returned_at: string | null;
    owner_received_by: string;
    owner_returned_by_name: string;
    created_at: string;
    updated_at: string;
  }>;

  if (thirdPartyRows.length > 0) {
    const maxRow = db.prepare("SELECT COALESCE(MAX(id), 0) AS max_id FROM movements").get() as { max_id: number };
    const existingCodes = (
      db.prepare("SELECT document_code FROM movements WHERE document_code LIKE 'MOV-%'").all() as Array<{
        document_code: string;
      }>
    ).map((r) => Number(r.document_code.replace(/^MOV-/, "")) || 0);
    let nextNum = Math.max(maxRow.max_id, ...existingCodes, 0) + 1;

    const insertMovement = db.prepare(`
      INSERT INTO movements (
        client_uuid, document_code, movement_type, equipment_id, equipment_name,
        patrimony, category, serial_number,
        origin_sector_id, origin_name, origin_location,
        destination_sector_id, destination_name, destination_location,
        department_sector_id, department_name,
        sector_id, sector_name, install_location,
        contact_person, received_by, reason, notes,
        status, is_permanent, version, out_at, due_at, scheduled_at,
        returned_at, completed_at, return_person, return_destination,
        registered_by_id, registered_by_name, returned_to_id, returned_to_name,
        created_at, updated_at
      ) VALUES (
        ?, ?, 'entrada', ?, ?,
        ?, ?, '',
        ?, ?, '',
        NULL, 'Setor de TI', '',
        ?, ?,
        ?, ?, '',
        ?, ?, ?, ?,
        ?, 0, 1, ?, NULL, NULL,
        ?, ?, ?, ?,
        ?, ?, NULL, ?,
        ?, ?
      )
    `);

    for (const eq of thirdPartyRows) {
      const code = `MOV-${String(nextNum++).padStart(4, "0")}`;
      const originName = eq.origin?.trim() || "Não informado";
      const reason = eq.reason?.trim() || "Recebido no TI";
      const receivedAt = eq.received_at || eq.created_at;
      const mappedStatus =
        eq.condition_status === "manutencao"
          ? "em_manutencao"
          : eq.condition_status === "avaliacao"
            ? "em_analise"
            : eq.condition_status === "devolvido_dono"
              ? "devolvido"
              : "recebido";
      const returnedAt = mappedStatus === "devolvido" ? eq.owner_returned_at || eq.updated_at : null;

      const info = insertMovement.run(
        crypto.randomUUID(),
        code,
        eq.id,
        eq.name,
        eq.patrimony || "",
        eq.category || "",
        eq.origin_sector_id,
        originName,
        eq.origin_sector_id,
        originName,
        eq.origin_sector_id,
        originName,
        eq.received_from || "",
        eq.received_from || "",
        reason,
        eq.notes || "",
        mappedStatus,
        receivedAt,
        returnedAt,
        returnedAt,
        eq.owner_received_by || "",
        returnedAt ? originName : "",
        eq.created_by_id,
        eq.created_by_name || "TI",
        eq.owner_returned_by_name || null,
        eq.created_at,
        eq.updated_at
      );
      const movId = Number(info.lastInsertRowid);
      insertEvent.run(
        movId,
        "created",
        null,
        mappedStatus === "devolvido" ? "recebido" : mappedStatus,
        "Entrada no TI registrada",
        reason,
        receivedAt,
        eq.created_by_id,
        eq.created_by_name || "TI",
        eq.created_at
      );
      if (mappedStatus === "devolvido" && returnedAt) {
        insertEvent.run(
          movId,
          "returned",
          "recebido",
          "devolvido",
          `Devolvido para ${originName}`,
          eq.owner_received_by ? `Recebido por ${eq.owner_received_by}` : "",
          returnedAt,
          null,
          eq.owner_returned_by_name || eq.created_by_name || "TI",
          returnedAt
        );
      }
    }
  }
}
