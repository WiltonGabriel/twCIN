import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export async function startProductionServer(rootDir, port = 3489) {
  const serverEntry = path.join(rootDir, "backend", "dist", "server.js");
  if (!fs.existsSync(serverEntry)) {
    throw new Error("Execute `npm run build` antes de rodar o teste E2E.");
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "twcin-e2e-"));
  const baseUrl = `http://127.0.0.1:${port}`;

  const server = spawn(process.execPath, [serverEntry], {
    cwd: path.join(rootDir, "backend"),
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      HOST: "127.0.0.1",
      DATA_DIR: tmpDir,
      SERVE_FRONTEND: "true",
      CORS_ORIGIN: baseUrl,
      AUTO_BACKUP_HOURS: "0",
      LOG_LEVEL: "error"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stderrBuf = "";
  server.stderr?.on("data", (chunk) => {
    stderrBuf += String(chunk);
  });

  let healthy = false;
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        const body = await res.json();
        assert.equal(body.ok, true);
        assert.equal(body.status, "ok");
        assert.ok(typeof body.version === "string" && body.version.length > 0);
        healthy = true;
        break;
      }
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  assert.ok(healthy, `Servidor de produção não respondeu em /api/health. stderr: ${stderrBuf.slice(-400)}`);

  const shutdownAndAudit = async () => {
    if (server.exitCode === null) {
      server.kill("SIGTERM");
      const exitResult = await new Promise((resolve) => {
        server.once("exit", (code, signal) => resolve({ code, signal }));
      });
      if (process.platform === "win32") {
        assert.ok(
          exitResult.code === 0 || exitResult.signal === "SIGTERM",
          `Encerramento inesperado no Windows: code=${exitResult.code}, signal=${exitResult.signal}`
        );
      } else {
        assert.equal(exitResult.code, 0, "Servidor deve encerrar com código 0 no SIGTERM");
      }
    }

    const dbPath = path.join(tmpDir, "twcin.db");
    assert.ok(fs.existsSync(dbPath), "Banco SQLite deve existir em DATA_DIR");

    const auditDb = new DatabaseSync(dbPath);
    try {
      const integrity = auditDb.prepare("PRAGMA integrity_check;").get();
      assert.equal(integrity.integrity_check, "ok", "SQLite PRAGMA integrity_check deve retornar ok");
      const fkErrors = auditDb.prepare("PRAGMA foreign_key_check;").all();
      assert.equal(fkErrors.length, 0, "Não deve haver violações de foreign key");
      const migrations = auditDb
        .prepare("SELECT version FROM schema_migrations ORDER BY version")
        .all()
        .map((r) => r.version);
      assert.deepEqual(migrations, [1, 2, 3, 4, 5, 6, 7]);
      const seqRow = auditDb.prepare("SELECT value FROM app_settings WHERE key = 'movement_code_seq'").get();
      assert.ok(seqRow && Number(seqRow.value) >= 1, "Sequência monotônica movement_code_seq deve estar persistida");
    } finally {
      auditDb.close();
    }
  };

  const cleanup = () => {
    try {
      if (server.exitCode === null) server.kill("SIGKILL");
    } catch {}
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {}
  };

  return { baseUrl, tmpDir, shutdownAndAudit, cleanup };
}
