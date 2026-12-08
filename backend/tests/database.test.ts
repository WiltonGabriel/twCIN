import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import type { EnvConfig } from "../src/config/env.js";
import { closeDatabaseCleanly, openDatabase } from "../src/db/connection.js";
import { runMigrations } from "../src/db/migrations/index.js";

function createFileEnv(dbPath: string, overrides?: Partial<EnvConfig>): EnvConfig {
  return {
    port: 0,
    host: "127.0.0.1",
    corsOrigin: "http://localhost:5173",
    cookieSecure: false,
    jwtSecret: crypto.randomBytes(32).toString("hex"),
    dbPath,
    seedAdminName: undefined,
    seedAdminUsername: undefined,
    seedAdminPassword: undefined,
    ...overrides
  };
}

function extractCookie(setCookieHeader: string | string[] | undefined): string {
  assert.ok(setCookieHeader, "Cookie de sessão deve ser definido");
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  return list.map((raw) => raw.split(";")[0]).join("; ");
}

function authHeaders(cookieHeader: string): Record<string, string> {
  const csrfMatch = cookieHeader.match(/(?:^|;\s*)twcin_csrf=([^;]+)/);
  return csrfMatch
    ? { cookie: cookieHeader, "x-csrf-token": decodeURIComponent(csrfMatch[1]) }
    : { cookie: cookieHeader };
}

describe("twCIN SQLite & Integridade", () => {
  const tmpDirs: string[] = [];
  let app: FastifyInstance | null = null;

  const makeTmpDbPath = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "twcin-db-suite-"));
    tmpDirs.push(dir);
    return path.join(dir, "twcin.db");
  };

  afterEach(async () => {
    if (app) {
      await app.close();
      app = null;
    }
    while (tmpDirs.length > 0) {
      const dir = tmpDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("aplica PRAGMAs de produção em disco, checkpoint WAL no fechamento e idempotência nas migrações 1..7", () => {
    const dbPath = makeTmpDbPath();
    const db = openDatabase(dbPath);
    runMigrations(db);
    // Reexecutar runMigrations não deve falhar nem duplicar versões
    runMigrations(db);

    const journal = (db.prepare("PRAGMA journal_mode;").get() as { journal_mode: string }).journal_mode;
    const syncMode = (db.prepare("PRAGMA synchronous;").get() as { synchronous: number }).synchronous;
    const fk = (db.prepare("PRAGMA foreign_keys;").get() as { foreign_keys: number }).foreign_keys;
    const busy = (db.prepare("PRAGMA busy_timeout;").get() as { timeout: number }).timeout;
    const tempStore = (db.prepare("PRAGMA temp_store;").get() as { temp_store: number }).temp_store;

    assert.equal(journal.toLowerCase(), "wal");
    assert.equal(syncMode, 2); // FULL
    assert.equal(fk, 1);
    assert.equal(busy, 5000);
    assert.equal(tempStore, 2); // MEMORY

    const versions = (
      db.prepare("SELECT version FROM schema_migrations ORDER BY version").all() as Array<{ version: number }>
    ).map((r) => r.version);
    assert.deepEqual(versions, [1, 2, 3, 4, 5, 6, 7]);

    closeDatabaseCleanly(db, false);

    const verifyDb = new DatabaseSync(dbPath);
    try {
      const integrity = (verifyDb.prepare("PRAGMA integrity_check;").get() as { integrity_check: string }).integrity_check;
      assert.equal(integrity, "ok");
      assert.deepEqual(verifyDb.prepare("PRAGMA foreign_key_check;").all(), []);
    } finally {
      verifyDb.close();
    }
  });

  it("persiste sequência monotônica MOV-XXXX após DELETE e reinício completo do servidor", async () => {
    const dbPath = makeTmpDbPath();
    const sharedSecret = crypto.randomBytes(32).toString("hex");

    const boot1 = await buildApp({
      env: createFileEnv(dbPath, { jwtSecret: sharedSecret }),
      globalRateLimitMax: 1000
    });
    app = boot1.app;

    const setupRes = await app.inject({
      method: "POST",
      url: "/api/auth/setup",
      payload: { username: "admin", password: "AdminPassword123" }
    });
    assert.equal(setupRes.statusCode, 201);
    const cookie1 = extractCookie(setupRes.headers["set-cookie"]);

    const m1 = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie1),
      payload: { movement_type: "entrada", equipment_name: "Switch 01", reason: "Bancada" }
    });
    assert.equal(m1.statusCode, 201);
    const code1 = m1.json().item.document_code as string;
    const id1 = m1.json().item.id as number;
    assert.equal(code1, "MOV-0001");

    const del = await app.inject({
      method: "DELETE",
      url: `/api/movements/${id1}`,
      headers: authHeaders(cookie1)
    });
    assert.equal(del.statusCode, 200);

    await app.close();
    app = null;

    // Reinicia em outro processo/instância apontando para o mesmo twcin.db
    const boot2 = await buildApp({
      env: createFileEnv(dbPath, { jwtSecret: sharedSecret }),
      globalRateLimitMax: 1000
    });
    app = boot2.app;

    const login2 = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "admin", password: "AdminPassword123" }
    });
    assert.equal(login2.statusCode, 200);
    const cookie2 = extractCookie(login2.headers["set-cookie"]);

    const m2 = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie2),
      payload: { movement_type: "entrada", equipment_name: "Monitor 02", reason: "Teste" }
    });
    assert.equal(m2.statusCode, 201);
    assert.equal(m2.json().item.document_code, "MOV-0002");
  });

  it("rejeita backup corrompido ou com foreign key quebrada preservando os dados atuais e limpa sessões vencidas no boot", async () => {
    const dbPath = makeTmpDbPath();
    const built = await buildApp({ env: createFileEnv(dbPath), globalRateLimitMax: 1000 });
    app = built.app;

    const setupRes = await app.inject({
      method: "POST",
      url: "/api/auth/setup",
      payload: { username: "admin", password: "AdminPassword123" }
    });
    assert.equal(setupRes.statusCode, 201);
    const cookie = extractCookie(setupRes.headers["set-cookie"]);

    // Insere sessões revogadas: 1 vencida e 1 ainda válida
    built.db
      .prepare("INSERT INTO revoked_sessions (jti, expires_at) VALUES (?, ?), (?, ?)")
      .run(
        "expired-jti",
        "2020-01-01T00:00:00.000Z",
        "active-jti",
        "2099-01-01T00:00:00.000Z"
      );

    // 1. Rejeita arquivo não-SQLite
    const badFile = await app.inject({
      method: "POST",
      url: "/api/backup/restore",
      headers: authHeaders(cookie),
      payload: { password: "AdminPassword123", backup_base64: Buffer.from("not-a-sqlite-file").toString("base64") }
    });
    assert.equal(badFile.statusCode, 400);

    // 2. Cria um backup válido e injeta FK órfã com foreign_keys OFF para simular corrupção referencial
    const validRes = await app.inject({
      method: "POST",
      url: "/api/backup",
      headers: authHeaders(cookie),
      payload: { password: "AdminPassword123" }
    });
    assert.equal(validRes.statusCode, 200);
    const corruptedPath = path.join(path.dirname(dbPath), "corrupted-fk.db");
    fs.writeFileSync(corruptedPath, validRes.rawPayload);

    const corruptDb = new DatabaseSync(corruptedPath);
    corruptDb.exec("PRAGMA foreign_keys = OFF;");
    corruptDb
      .prepare(
        `INSERT INTO movements (
           client_uuid, document_code, movement_type, equipment_id, equipment_name,
           status, out_at, registered_by_name, created_at, updated_at
         ) VALUES ('bad-uuid', 'MOV-0999', 'entrada', 999999, 'Órfão', 'recebido', ?, 'Admin', ?, ?)`
      )
      .run(new Date().toISOString(), new Date().toISOString(), new Date().toISOString());
    corruptDb.close();

    const fkRejected = await app.inject({
      method: "POST",
      url: "/api/backup/restore",
      headers: authHeaders(cookie),
      payload: { password: "AdminPassword123", backup_base64: fs.readFileSync(corruptedPath).toString("base64") }
    });
    assert.equal(fkRejected.statusCode, 400);
    assert.match(fkRejected.json().error, /referências inválidas/i);

    // Garante que o rollback manteve o banco ao vivo íntegro e sem o registro órfão
    const countOrphan = (
      built.db.prepare("SELECT COUNT(*) AS c FROM movements WHERE client_uuid = 'bad-uuid'").get() as { c: number }
    ).c;
    assert.equal(countOrphan, 0);

    await app.close();
    app = null;

    // 3. Reabre servidor e confirma limpeza apenas da sessão vencida
    const rebooted = await buildApp({ env: createFileEnv(dbPath), globalRateLimitMax: 1000 });
    app = rebooted.app;
    const jtis = (
      rebooted.db.prepare("SELECT jti FROM revoked_sessions ORDER BY jti").all() as Array<{ jti: string }>
    ).map((r) => r.jti);
    assert.deepEqual(jtis, ["active-jti"]);
  });
});
