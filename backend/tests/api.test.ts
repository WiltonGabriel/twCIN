import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import type { EnvConfig } from "../src/config/env.js";
import { listenWithPortPolicy } from "../src/config/listen.js";
import { runMigrations } from "../src/db/migrations/index.js";
import { runScheduledBackup } from "../src/services/backup.service.js";

function createTestEnv(overrides?: Partial<EnvConfig>): EnvConfig {
  return {
    port: 0,
    host: "127.0.0.1",
    corsOrigin: "http://localhost:5173",
    cookieSecure: false,
    jwtSecret: crypto.randomBytes(32).toString("hex"),
    dbPath: ":memory:",
    seedAdminName: "Técnico Um",
    seedAdminUsername: "tecnico1",
    seedAdminPassword: "test-password-123",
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

async function loginAndCompleteFirstPassword(
  app: FastifyInstance,
  username: string,
  currentPassword: string,
  newPassword: string
): Promise<string> {
  const loginRes = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { username, password: currentPassword }
  });
  assert.equal(loginRes.statusCode, 200);
  const firstCookie = extractCookie(loginRes.headers["set-cookie"]);

  if (loginRes.json().user.must_change_password) {
    const changeRes = await app.inject({
      method: "POST",
      url: "/api/auth/change-password",
      headers: authHeaders(firstCookie),
      payload: { current_password: currentPassword, new_password: newPassword }
    });
    assert.equal(changeRes.statusCode, 200);
    assert.equal(changeRes.json().user.must_change_password, false);
    return extractCookie(changeRes.headers["set-cookie"]);
  }

  return firstCookie;
}

describe("twCIN API", () => {
  let app: FastifyInstance | null = null;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = null;
    }
  });

  it("permite setup inicial único quando não há usuários e bloqueia segundo setup", async () => {
    const built = await buildApp({
      env: createTestEnv({
        seedAdminName: undefined,
        seedAdminUsername: undefined,
        seedAdminPassword: undefined
      })
    });
    app = built.app;

    const statusBefore = await app.inject({ method: "GET", url: "/api/auth/status" });
    assert.equal(statusBefore.statusCode, 200);
    assert.equal(statusBefore.json().needs_setup, true);

    const setupRes = await app.inject({
      method: "POST",
      url: "/api/auth/setup",
      payload: {
        full_name: "Admin TI",
        username: "adminti",
        password: "senha-forte-setup-99",
        app_name: "TechBench",
        org_name: "Empresa Exemplo"
      }
    });
    assert.equal(setupRes.statusCode, 201);
    assert.equal(setupRes.json().user.must_change_password, false);

    const statusAfter = await app.inject({ method: "GET", url: "/api/auth/status" });
    assert.equal(statusAfter.json().needs_setup, false);

    const secondSetup = await app.inject({
      method: "POST",
      url: "/api/auth/setup",
      payload: {
        full_name: "Outro",
        username: "outro",
        password: "outra-senha-99"
      }
    });
    assert.equal(secondSetup.statusCode, 409);

    const pubSettings = await app.inject({ method: "GET", url: "/api/settings/public" });
    assert.equal(pubSettings.json().settings.app_name, "TechBench");
    assert.equal(pubSettings.json().settings.org_name, "Empresa Exemplo");
  });

  it("exige troca de senha no primeiro login, invalida token antigo, bloqueia rota sem troca e aplica rate limit", async () => {
    const built = await buildApp({
      env: createTestEnv(),
      loginRateLimitMax: 3,
      globalRateLimitMax: 100
    });
    app = built.app;

    const unauthRes = await app.inject({ method: "GET", url: "/api/catalogs/equipments" });
    assert.equal(unauthRes.statusCode, 401);

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "tecnico1", password: "test-password-123" }
    });
    assert.equal(loginRes.statusCode, 200);
    assert.equal(loginRes.json().user.must_change_password, true);
    assert.ok(loginRes.json().user.last_login_at);
    const initialCookie = extractCookie(loginRes.headers["set-cookie"]);

    const blockedEquip = await app.inject({
      method: "GET",
      url: "/api/catalogs/equipments",
      headers: authHeaders(initialCookie)
    });
    assert.equal(blockedEquip.statusCode, 403);
    assert.equal(blockedEquip.json().code, "PASSWORD_CHANGE_REQUIRED");

    const samePassRes = await app.inject({
      method: "POST",
      url: "/api/auth/change-password",
      headers: authHeaders(initialCookie),
      payload: { current_password: "test-password-123", new_password: "test-password-123" }
    });
    assert.equal(samePassRes.statusCode, 400);

    const changeRes = await app.inject({
      method: "POST",
      url: "/api/auth/change-password",
      headers: authHeaders(initialCookie),
      payload: { current_password: "test-password-123", new_password: "nova-senha-segura-99" }
    });
    assert.equal(changeRes.statusCode, 200);
    assert.equal(changeRes.json().user.must_change_password, false);
    const freshCookie = extractCookie(changeRes.headers["set-cookie"]);

    const staleRes = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: authHeaders(initialCookie)
    });
    assert.equal(staleRes.statusCode, 401);

    const allowedEquip = await app.inject({
      method: "GET",
      url: "/api/catalogs/equipments",
      headers: authHeaders(freshCookie)
    });
    assert.equal(allowedEquip.statusCode, 200);

    await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "tecnico1", password: "wrong" }
    });
    await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "tecnico1", password: "wrong" }
    });
    const rateLimited = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "tecnico1", password: "wrong" }
    });
    assert.equal(rateLimited.statusCode, 429);
  });

  it("cadastra equipamentos com origem, propriedade e situação, consulta detalhes com movimentações e grava audit_logs", async () => {
    const built = await buildApp({ env: createTestEnv() });
    app = built.app;

    const cookie = await loginAndCompleteFirstPassword(
      app,
      "tecnico1",
      "test-password-123",
      "tecnico1-nova-senha-2026"
    );

    const createEqRes = await app.inject({
      method: "POST",
      url: "/api/catalogs/equipments",
      headers: authHeaders(cookie),
      payload: {
        name: "Notebook Recepção 02",
        ownership_type: "terceiro",
        condition_status: "manutencao",
        origin: "Recepção",
        received_from: "Ana",
        reason: "Tela piscando e bateria viciada"
      }
    });
    assert.equal(createEqRes.statusCode, 201);
    const eq = createEqRes.json().item;
    assert.equal(eq.patrimony, null);
    assert.equal(eq.ownership_type, "terceiro");
    assert.equal(eq.condition_status, "manutencao");
    assert.equal(eq.received_from, "Ana");
    assert.equal(eq.created_by_name, "Técnico Um");

    // Rejeita item sem nome/identificação (local de instalação agora é opcional).
    const missingNameRes = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie),
      payload: {
        movement_type: "saida",
        equipment_id: eq.id,
        equipment_name: "",
        destination_name: "Recepção"
      }
    });
    assert.equal(missingNameRes.statusCode, 400);

    // Equipamento em manutenção não pode sair (decisão de produto).
    const blockedMovRes = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie),
      payload: {
        movement_type: "saida",
        equipment_id: eq.id,
        equipment_name: eq.name,
        sector_name: "Recepção",
        install_location: "Balcão Principal"
      }
    });
    assert.equal(blockedMovRes.statusCode, 400);

    // Atualiza situação do equipamento
    const patchEqRes = await app.inject({
      method: "PATCH",
      url: `/api/catalogs/equipments/${eq.id}`,
      headers: authHeaders(cookie),
      payload: {
        condition_status: "disponivel",
        expected_version: eq.version
      }
    });
    assert.equal(patchEqRes.statusCode, 200);
    assert.equal(patchEqRes.json().item.version, 2);

    const movRes = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie),
      payload: {
        movement_type: "saida",
        equipment_id: eq.id,
        equipment_name: eq.name,
        sector_name: "Recepção",
        install_location: "Balcão Principal"
      }
    });
    assert.equal(movRes.statusCode, 201);

    // Consulta detalhes do equipamento com movimentações vinculadas
    const detailsRes = await app.inject({
      method: "GET",
      url: `/api/catalogs/equipments/${eq.id}`,
      headers: authHeaders(cookie)
    });
    assert.equal(detailsRes.statusCode, 200);
    assert.equal(detailsRes.json().item.condition_status, "emprestado", "situação atualizada pela saída");
    assert.equal(detailsRes.json().movements.length, 1);

    const auditRes = await app.inject({
      method: "GET",
      url: `/api/audit?entity=catalog_equipment&entity_id=${eq.id}`,
      headers: authHeaders(cookie)
    });
    assert.equal(auditRes.statusCode, 200);
    // CREATE + STATUS_CHANGE manual + STATUS_CHANGE automático da saída
    assert.equal(auditRes.json().items.length, 3);
  });

  it("cria movimentação, registra devolução e garante idempotência e conflito no /api/sync", async () => {
    const built = await buildApp({ env: createTestEnv() });
    app = built.app;

    const cookie = await loginAndCompleteFirstPassword(
      app,
      "tecnico1",
      "test-password-123",
      "tecnico1-nova-senha-2026"
    );

    const offlineUuid = crypto.randomUUID();
    const syncRes1 = await app.inject({
      method: "POST",
      url: "/api/sync",
      headers: authHeaders(cookie),
      payload: {
        operations: [
          {
            op_id: "op-1",
            type: "movement.create",
            payload: {
              client_uuid: offlineUuid,
              movement_type: "emprestimo",
              equipment_name: "Projetor Epson S41+",
              patrimony: "PAT-0205",
              sector_name: "Setor Audiovisual",
              install_location: "Sala 102"
            }
          }
        ]
      }
    });
    assert.equal(syncRes1.statusCode, 200);
    const createdMov = syncRes1.json().results[0].record;
    assert.equal(createdMov.document_code, "MOV-0001");
    assert.equal(createdMov.registered_by_name, "Técnico Um");
    assert.equal(createdMov.received_by, "");

    const syncResDup = await app.inject({
      method: "POST",
      url: "/api/sync",
      headers: authHeaders(cookie),
      payload: {
        operations: [
          {
            op_id: "op-1",
            type: "movement.create",
            payload: {
              client_uuid: offlineUuid,
              movement_type: "emprestimo",
              equipment_name: "Projetor Epson S41+",
              patrimony: "PAT-0205",
              sector_name: "Setor Audiovisual",
              install_location: "Sala 102"
            }
          }
        ]
      }
    });
    assert.equal(syncResDup.json().snapshot.movements.length, 1);

    const retRes = await app.inject({
      method: "POST",
      url: `/api/movements/${createdMov.id}/return`,
      headers: authHeaders(cookie),
      payload: {}
    });
    assert.equal(retRes.statusCode, 200);
    assert.equal(retRes.json().item.status, "devolvido");
    assert.equal(retRes.json().item.version, 2);

    const syncConflictRes = await app.inject({
      method: "POST",
      url: "/api/sync",
      headers: authHeaders(cookie),
      payload: {
        operations: [
          {
            op_id: "op-stale",
            type: "movement.update",
            entity_id: createdMov.id,
            payload: {
              install_location: "Auditório",
              expected_version: 1
            }
          }
        ]
      }
    });
    assert.equal(syncConflictRes.statusCode, 200);
    assert.equal(syncConflictRes.json().results[0].status, "conflict");

    const syncSectorRes = await app.inject({
      method: "POST",
      url: "/api/sync",
      headers: authHeaders(cookie),
      payload: {
        operations: [
          {
            op_id: "op-sec-1",
            type: "sector.create",
            payload: {
              name: "Almoxarifado Central",
              is_default: false
            }
          },
          {
            op_id: "op-sec-2",
            type: "sector.create",
            payload: {
              name: "almoxarifado central",
              is_default: false
            }
          }
        ]
      }
    });
    assert.equal(syncSectorRes.statusCode, 200);
    assert.equal(syncSectorRes.json().results[0].status, "applied");
    assert.equal(syncSectorRes.json().results[1].status, "applied");
    assert.equal(syncSectorRes.json().results[0].record.id, syncSectorRes.json().results[1].record.id);
    assert.ok(
      syncSectorRes
        .json()
        .snapshot.catalog_sectors.some((s: { name: string }) => s.name === "Almoxarifado Central")
    );
  });

  it("cria usuários, valida configurações de organização e bloqueia SVG inseguro", async () => {
    const built = await buildApp({ env: createTestEnv() });
    app = built.app;

    const cookie = await loginAndCompleteFirstPassword(
      app,
      "tecnico1",
      "test-password-123",
      "tecnico1-nova-senha-2026"
    );

    const createNoForceRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: authHeaders(cookie),
      payload: {
        full_name: "Técnico Dois",
        username: "tecnico2",
        password: "secret-user-1",
        must_change_password: false
      }
    });
    assert.equal(createNoForceRes.statusCode, 201);
    const user2Id = createNoForceRes.json().item.id;
    assert.equal(createNoForceRes.json().item.must_change_password, 0);

    const login2 = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "tecnico2", password: "secret-user-1" }
    });
    assert.equal(login2.statusCode, 200);
    const cookie2 = extractCookie(login2.headers["set-cookie"]);

    const revokeRes = await app.inject({
      method: "POST",
      url: `/api/users/${user2Id}/revoke-sessions`,
      headers: authHeaders(cookie),
      payload: {}
    });
    assert.equal(revokeRes.statusCode, 200);

    const afterRevoke = await app.inject({
      method: "GET",
      url: "/api/catalogs/equipments",
      headers: authHeaders(cookie2)
    });
    assert.equal(afterRevoke.statusCode, 401);

    const disableRes = await app.inject({
      method: "PATCH",
      url: `/api/users/${user2Id}`,
      headers: authHeaders(cookie),
      payload: { active: false }
    });
    assert.equal(disableRes.statusCode, 200);

    const loginDisabled = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "tecnico2", password: "secret-user-1" }
    });
    assert.equal(loginDisabled.statusCode, 401);

    const svgReject = await app.inject({
      method: "PATCH",
      url: "/api/settings",
      headers: authHeaders(cookie),
      payload: {
        logo_data_url: "data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+"
      }
    });
    assert.equal(svgReject.statusCode, 400);

    const pngValid = await app.inject({
      method: "PATCH",
      url: "/api/settings",
      headers: authHeaders(cookie),
      payload: {
        app_name: "twCIN Custom",
        org_name: "Minha Organização",
        org_subtitle: "Campus Central",
        org_document: "00.000.000/0001-00",
        org_contact: "ti@exemplo.com",
        loan_term_footer: "Devolver na sala B-12.",
        theme_preset: "custom",
        brand_color: "#047857",
        accent_color: "#0f766e",
        bg_color: "#f0fdf7",
        bg_overlay_opacity: 80
      }
    });
    assert.equal(pngValid.statusCode, 200);
    assert.equal(pngValid.json().settings.org_name, "Minha Organização");
    assert.equal(pngValid.json().settings.org_subtitle, "Campus Central");
    assert.equal(pngValid.json().settings.brand_color, "#047857");
    assert.equal(pngValid.json().settings.bg_overlay_opacity, 80);

    const invalidColor = await app.inject({
      method: "PATCH",
      url: "/api/settings",
      headers: authHeaders(cookie),
      payload: { brand_color: "red" }
    });
    assert.equal(invalidColor.statusCode, 400);

    const svgBgReject = await app.inject({
      method: "PATCH",
      url: "/api/settings",
      headers: authHeaders(cookie),
      payload: { bg_image_data_url: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" }
    });
    assert.equal(svgBgReject.statusCode, 400);
  });
});

describe("twCIN API — correções da auditoria (fase 1)", () => {
  let app: FastifyInstance | null = null;
  let cookie = "";

  async function setup(options?: { loginRateLimitMax?: number }) {
    const built = await buildApp({
      env: createTestEnv(),
      globalRateLimitMax: 1000,
      loginRateLimitMax: options?.loginRateLimitMax
    });
    app = built.app;
    cookie = await loginAndCompleteFirstPassword(app, "tecnico1", "test-password-123", "tecnico1-nova-senha-2026");
    return app;
  }

  async function call(method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) {
    const res = await app!.inject({ method, url, headers: authHeaders(cookie), payload: payload as any });
    return { status: res.statusCode, body: res.json() };
  }

  const baseMovement = {
    movement_type: "saida",
    equipment_name: "Mouse USB",
    sector_name: "RH",
    install_location: "Sala 1"
  };

  afterEach(async () => {
    if (app) {
      await app.close();
      app = null;
    }
  });

  it("rejeita datas inválidas e devolução anterior à saída", async () => {
    await setup();

    const lixo = await call("POST", "/api/movements", { ...baseMovement, out_at: "aaaaaaaaaa" });
    assert.equal(lixo.status, 400);

    const mov = await call("POST", "/api/movements", { ...baseMovement, out_at: "2026-11-10T10:00:00.000Z" });
    assert.equal(mov.status, 201);
    const id = mov.body.item.id;

    const antes = await call("POST", `/api/movements/${id}/return`, { returned_at: "2026-11-09T10:00:00.000Z" });
    assert.equal(antes.status, 400);

    const ok = await call("POST", `/api/movements/${id}/return`, { returned_at: "2026-11-10T12:00:00.000Z" });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.item.status, "devolvido");

    const saidaDepois = await call("PATCH", `/api/movements/${id}`, { out_at: "2026-11-11T10:00:00.000Z" });
    assert.equal(saidaDepois.status, 400);
  });

  it("impede estados impossíveis na edição de movimentações", async () => {
    await setup();

    const mov = (await call("POST", "/api/movements", baseMovement)).body.item;
    await call("POST", `/api/movements/${mov.id}/return`, {});

    const semData = await call("PATCH", `/api/movements/${mov.id}`, { returned_at: null });
    assert.equal(semData.status, 400);

    const emprestimo = (await call("POST", "/api/movements", { ...baseMovement, equipment_name: "Teclado" })).body.item;
    const etapaDeEntradaEmSaida = await call("PATCH", `/api/movements/${emprestimo.id}`, {
      status: "em_manutencao",
      movement_type: "saida"
    });
    assert.equal(etapaDeEntradaEmSaida.status, 400);

    const dataSemDevolucao = await call("PATCH", `/api/movements/${emprestimo.id}`, {
      returned_at: "2030-01-01T00:00:00.000Z"
    });
    assert.equal(dataSemDevolucao.status, 400);

    // Trocar o tipo legado (instalacao_fixa) ajusta is_permanent = true e mantém status em_uso.
    const virouFixo = await call("PATCH", `/api/movements/${emprestimo.id}`, {
      movement_type: "instalacao_fixa",
      is_permanent: true
    });
    assert.equal(virouFixo.status, 200);
    assert.equal(virouFixo.body.item.status, "em_uso");
    assert.equal(virouFixo.body.item.is_permanent, 1);
  });

  it("responde 400 (e não 500) para setor ou equipamento inexistente", async () => {
    await setup();

    const setor = await call("POST", "/api/movements", { ...baseMovement, sector_id: 9999 });
    assert.equal(setor.status, 400);

    const equipamento = await call("POST", "/api/movements", { ...baseMovement, equipment_id: 9999 });
    assert.equal(equipamento.status, 400);

    const local = await call("POST", "/api/catalogs/locations", { name: "Sala X", sector_id: 9999 });
    assert.equal(local.status, 400);
  });

  it("bloqueia saída de equipamento descartado, inativo ou que já está fora", async () => {
    await setup();

    const descartado = (
      await call("POST", "/api/catalogs/equipments", { name: "Notebook Velho", condition_status: "descartado" })
    ).body.item;
    const r1 = await call("POST", "/api/movements", {
      ...baseMovement,
      equipment_id: descartado.id,
      equipment_name: descartado.name
    });
    assert.equal(r1.status, 400);

    const inativo = (await call("POST", "/api/catalogs/equipments", { name: "Monitor Antigo" })).body.item;
    await call("PATCH", `/api/catalogs/equipments/${inativo.id}`, { active: false });
    const r2 = await call("POST", "/api/movements", { ...baseMovement, equipment_id: inativo.id, equipment_name: inativo.name });
    assert.equal(r2.status, 400);

    const notebook = (await call("POST", "/api/catalogs/equipments", { name: "Notebook", patrimony: "PAT-1" })).body.item;
    const primeiro = await call("POST", "/api/movements", {
      ...baseMovement,
      equipment_id: notebook.id,
      equipment_name: notebook.name
    });
    assert.equal(primeiro.status, 201);
    assert.equal(primeiro.body.item.patrimony, "PAT-1", "patrimônio herdado do catálogo");

    const segundo = await call("POST", "/api/movements", {
      ...baseMovement,
      sector_name: "Financeiro",
      equipment_id: notebook.id,
      equipment_name: notebook.name
    });
    assert.equal(segundo.status, 409);

    await call("POST", `/api/movements/${primeiro.body.item.id}/return`, {});
    const depoisDaDevolucao = await call("POST", "/api/movements", {
      ...baseMovement,
      equipment_id: notebook.id,
      equipment_name: notebook.name
    });
    assert.equal(depoisDaDevolucao.status, 201);

    // Reabrir a movimentação antiga agora conflita com a nova.
    const reabrir = await call("PATCH", `/api/movements/${primeiro.body.item.id}`, { status: "ativo" });
    assert.equal(reabrir.status, 409);
  });

  it("sincronização: operação inválida não derruba o lote e edições offline seguidas são aplicadas", async () => {
    await setup();

    const lote = await call("POST", "/api/sync", {
      operations: [
        { op_id: "ok", type: "sector.create", payload: { name: "Financeiro" } },
        { op_id: "ruim", type: "movement.create", payload: { equipment_name: "", sector_name: "Y" } }
      ]
    });
    assert.equal(lote.status, 200);
    assert.deepEqual(
      lote.body.results.map((r: { op_id: string; status: string }) => [r.op_id, r.status]),
      [
        ["ok", "applied"],
        ["ruim", "error"]
      ]
    );

    const mov = (await call("POST", "/api/movements", baseMovement)).body.item;
    // O frontend agora incrementa a versão local a cada operação enfileirada.
    const seguidas = await call("POST", "/api/sync", {
      operations: [
        { op_id: "e1", type: "movement.update", entity_id: mov.id, payload: { notes: "edição 1", expected_version: mov.version } },
        { op_id: "e2", type: "movement.return", entity_id: mov.id, payload: { expected_version: mov.version + 1 } }
      ]
    });
    assert.deepEqual(
      seguidas.body.results.map((r: { status: string }) => r.status),
      ["applied", "applied"]
    );
  });

  it("não sugere setores desativados vindos do histórico", async () => {
    await setup();

    const setor = (await call("POST", "/api/catalogs/sectors", { name: "Almoxarifado" })).body.item;
    await call("POST", "/api/movements", { ...baseMovement, sector_name: "Almoxarifado", sector_id: setor.id });
    await call("PATCH", `/api/catalogs/sectors/${setor.id}`, { active: false });

    const sugestoes = await call("GET", "/api/catalogs/suggestions");
    assert.equal(
      sugestoes.body.sectors.some((s: { name: string }) => s.name === "Almoxarifado"),
      false
    );
  });

  it("situação do equipamento acompanha saída, troca de tipo e devolução", async () => {
    await setup();

    const eq = (await call("POST", "/api/catalogs/equipments", { name: "Projetor", patrimony: "PJ-1" })).body.item;
    const mov = (
      await call("POST", "/api/movements", { ...baseMovement, equipment_id: eq.id, equipment_name: eq.name })
    ).body.item;
    const situacao = async () => (await call("GET", `/api/catalogs/equipments/${eq.id}`)).body.item.condition_status;

    assert.equal(await situacao(), "emprestado");

    // Edição manual da situação com movimentação aberta é bloqueada.
    const manual = await call("PATCH", `/api/catalogs/equipments/${eq.id}`, { condition_status: "disponivel" });
    assert.equal(manual.status, 409);
    const desativar = await call("PATCH", `/api/catalogs/equipments/${eq.id}`, { active: false });
    assert.equal(desativar.status, 409);

    await call("PATCH", `/api/movements/${mov.id}`, { is_permanent: true });
    assert.equal(await situacao(), "em_uso");

    // Desfazer a instalação fixa devolve o equipamento.
    const desfeita = await call("POST", `/api/movements/${mov.id}/return`, {});
    assert.equal(desfeita.status, 200);
    assert.equal(await situacao(), "disponivel");

    // "Emprestado" não pode ser definido à mão.
    const emprestadoManual = await call("PATCH", `/api/catalogs/equipments/${eq.id}`, { condition_status: "emprestado" });
    assert.equal(emprestadoManual.status, 400);
  });

  it("bloqueia empréstimo de equipamento em manutenção ou avaliação", async () => {
    await setup();
    for (const condition_status of ["manutencao", "avaliacao"]) {
      const eq = (await call("POST", "/api/catalogs/equipments", { name: `Item ${condition_status}`, condition_status })).body
        .item;
      const res = await call("POST", "/api/movements", { ...baseMovement, equipment_id: eq.id, equipment_name: eq.name });
      assert.equal(res.status, 400, condition_status);
    }
  });

  it("aplica prazo padrão de devolução e lista atrasados", async () => {
    await setup();

    const settings = await call("PATCH", "/api/settings", { loan_default_days: 3 });
    assert.equal(settings.body.settings.loan_default_days, 3);

    const outAt = "2026-01-10T12:00:00.000Z";
    const comPrazo = (await call("POST", "/api/movements", { ...baseMovement, out_at: outAt })).body.item;
    assert.equal(comPrazo.due_at, "2026-01-13T12:00:00.000Z");

    const semPrazo = (await call("POST", "/api/movements", { ...baseMovement, equipment_name: "Cabo", due_at: null })).body
      .item;
    assert.equal(semPrazo.due_at, null);

    const fixa = (
      await call("POST", "/api/movements", { ...baseMovement, equipment_name: "Rack", movement_type: "instalacao_fixa" })
    ).body.item;
    assert.equal(fixa.due_at, null, "instalação fixa não tem prazo");

    const prazoAntes = await call("POST", "/api/movements", {
      ...baseMovement,
      out_at: outAt,
      due_at: "2026-01-09T00:00:00.000Z"
    });
    assert.equal(prazoAntes.status, 400);

    const atrasados = await call("GET", "/api/movements?overdue=true");
    assert.deepEqual(
      atrasados.body.items.map((m: { id: number }) => m.id),
      [comPrazo.id]
    );
  });

  it("devolve equipamento de terceiro ao dono", async () => {
    await setup();

    const proprio = (await call("POST", "/api/catalogs/equipments", { name: "Switch" })).body.item;
    const naoTerceiro = await call("POST", `/api/catalogs/equipments/${proprio.id}/return-to-owner`, {
      received_by: "Maria"
    });
    assert.equal(naoTerceiro.status, 400);

    const terceiro = (
      await call("POST", "/api/catalogs/equipments", { name: "Notebook do Financeiro", ownership_type: "terceiro" })
    ).body.item;
    const mov = (
      await call("POST", "/api/movements", { ...baseMovement, equipment_id: terceiro.id, equipment_name: terceiro.name })
    ).body.item;

    const comMovimentacaoAberta = await call("POST", `/api/catalogs/equipments/${terceiro.id}/return-to-owner`, {
      received_by: "Maria"
    });
    assert.equal(comMovimentacaoAberta.status, 409);

    await call("POST", `/api/movements/${mov.id}/return`, {});
    const ok = await call("POST", `/api/catalogs/equipments/${terceiro.id}/return-to-owner`, {
      received_by: "Maria",
      notes: "Consertado"
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.item.condition_status, "devolvido_dono");
    assert.equal(ok.body.item.active, 0);
    assert.equal(ok.body.item.owner_received_by, "Maria");

    const depois = await call("POST", "/api/movements", {
      ...baseMovement,
      equipment_id: terceiro.id,
      equipment_name: terceiro.name
    });
    assert.equal(depois.status, 400, "não pode mais sair");
  });

  it("logout invalida o token copiado e logout-all encerra todas as sessões", async () => {
    await setup();
    const tokenCopiado = cookie;

    const logout = await app!.inject({ method: "POST", url: "/api/auth/logout", headers: authHeaders(tokenCopiado) });
    assert.equal(logout.statusCode, 200);
    const reuso = await app!.inject({ method: "GET", url: "/api/auth/me", headers: authHeaders(tokenCopiado) });
    assert.equal(reuso.statusCode, 401, "token não vale mais depois do logout");

    const login1 = await app!.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "tecnico1", password: "tecnico1-nova-senha-2026" }
    });
    const login2 = await app!.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "tecnico1", password: "tecnico1-nova-senha-2026" }
    });
    const c1 = extractCookie(login1.headers["set-cookie"]);
    const c2 = extractCookie(login2.headers["set-cookie"]);
    await app!.inject({ method: "POST", url: "/api/auth/logout-all", headers: authHeaders(c1) });
    const outro = await app!.inject({ method: "GET", url: "/api/auth/me", headers: { cookie: c2 } });
    assert.equal(outro.statusCode, 401);
  });

  it("exige senha de no mínimo 8 caracteres também ao criar usuário", async () => {
    await setup();
    const curta = await call("POST", "/api/users", { full_name: "Fulano", username: "fulano", password: "123456" });
    assert.equal(curta.status, 400);
  });

  it("pagina a auditoria por cursor", async () => {
    await setup();
    for (let i = 0; i < 5; i++) {
      await call("POST", "/api/catalogs/sectors", { name: `Setor ${i}` });
    }
    const p1 = await call("GET", "/api/audit?entity=catalog_sector&limit=2");
    assert.equal(p1.body.items.length, 2);
    assert.ok(p1.body.next_before_id);
    const p2 = await call("GET", `/api/audit?entity=catalog_sector&limit=2&before_id=${p1.body.next_before_id}`);
    const p3 = await call("GET", `/api/audit?entity=catalog_sector&limit=2&before_id=${p2.body.next_before_id}`);
    const ids = [...p1.body.items, ...p2.body.items, ...p3.body.items].map((i: { id: number }) => i.id);
    assert.equal(new Set(ids).size, 5);
    assert.equal(p3.body.next_before_id, null);
  });

  it("gera backup do banco somente com a senha correta", async () => {
    await setup();
    const errada = await app!.inject({
      method: "POST",
      url: "/api/backup",
      headers: authHeaders(cookie),
      payload: { password: "senha-errada" }
    });
    assert.equal(errada.statusCode, 400);

    const ok = await app!.inject({
      method: "POST",
      url: "/api/backup",
      headers: authHeaders(cookie),
      payload: { password: "tecnico1-nova-senha-2026" }
    });
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.rawPayload.subarray(0, 15).toString(), "SQLite format 3");
  });

  it("não deixa X-Forwarded-For forjado contornar o rate limit de login por padrão", async () => {
    await setup({ loginRateLimitMax: 3 });

    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await app!.inject({
        method: "POST",
        url: "/api/auth/login",
        headers: { "x-forwarded-for": `10.0.0.${i}` },
        payload: { username: "tecnico1", password: "errada" }
      });
      statuses.push(res.statusCode);
    }
    assert.ok(statuses.includes(429), `esperado 429, recebido ${statuses.join(",")}`);
  });

  it("resolve equipment_client_uuid no mesmo lote de sincronização offline", async () => {
    await setup();
    const eqUuid = crypto.randomUUID();
    const movUuid = crypto.randomUUID();

    const batch = await call("POST", "/api/sync", {
      operations: [
        {
          op_id: "op-eq",
          type: "equipment.create",
          payload: { client_uuid: eqUuid, name: "Switch Offline", patrimony: "SW-OFF-1" }
        },
        {
          op_id: "op-mov",
          type: "movement.create",
          payload: {
            client_uuid: movUuid,
            movement_type: "emprestimo",
            equipment_id: null,
            equipment_client_uuid: eqUuid,
            equipment_name: "Switch Offline",
            sector_name: "Redes",
            install_location: "Rack B"
          }
        },
        {
          op_id: "op-bad",
          type: "movement.create",
          payload: {
            equipment_id: null,
            equipment_client_uuid: crypto.randomUUID(),
            equipment_name: "Inexistente",
            sector_name: "Redes",
            install_location: "Rack B"
          }
        }
      ]
    });

    assert.equal(batch.status, 200);
    assert.deepEqual(
      batch.body.results.map((r: { op_id: string; status: string }) => [r.op_id, r.status]),
      [
        ["op-eq", "applied"],
        ["op-mov", "applied"],
        ["op-bad", "error"]
      ]
    );
    const createdEq = batch.body.results[0].record;
    const createdMov = batch.body.results[1].record;
    assert.equal(createdMov.equipment_id, createdEq.id);
    assert.equal(createdMov.patrimony, "SW-OFF-1");
    assert.equal(
      batch.body.snapshot.catalog_equipments.find((e: { id: number }) => e.id === createdEq.id).condition_status,
      "emprestado"
    );
  });

  it("concede acesso igualitário à equipe de TI e impede desativar a si mesmo ou o último usuário ativo", async () => {
    await setup();

    const me = await call("GET", "/api/auth/me");
    const createColleague = await call("POST", "/api/users", {
      full_name: "Colega TI",
      username: "colega1",
      password: "senha-colega-2026",
      must_change_password: false
    });
    assert.equal(createColleague.status, 201);
    const colleagueId = createColleague.body.item.id;

    // Não pode desativar a própria conta logada.
    const selfDisable = await call("PATCH", `/api/users/${me.body.user.id}`, { active: false });
    assert.equal(selfDisable.status, 400);

    const colleagueLogin = await app!.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "colega1", password: "senha-colega-2026" }
    });
    const colleagueCookie = extractCookie(colleagueLogin.headers["set-cookie"]);

    // Segundo integrante tem acesso total igualitário (equipe, configurações e backup).
    const settingsRes = await app!.inject({
      method: "PATCH",
      url: "/api/settings",
      headers: authHeaders(colleagueCookie),
      payload: { org_name: "TI Colégio Isaac Newton" }
    });
    assert.equal(settingsRes.statusCode, 200);

    const backupRes = await app!.inject({
      method: "POST",
      url: "/api/backup",
      headers: authHeaders(colleagueCookie),
      payload: { password: "senha-colega-2026" }
    });
    assert.equal(backupRes.statusCode, 200);

    const renameRes = await app!.inject({
      method: "PATCH",
      url: `/api/users/${colleagueId}`,
      headers: authHeaders(colleagueCookie),
      payload: { full_name: "Colega TI Atualizado" }
    });
    assert.equal(renameRes.statusCode, 200);
  });

  it("serve o frontend estático com fallback SPA quando serveFrontend=true", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "twcin-static-"));
    try {
      fs.mkdirSync(path.join(tmpDir, "assets"), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, "index.html"), "<!doctype html><html><body>SPA</body></html>");
      fs.writeFileSync(path.join(tmpDir, "assets", "app.js"), "console.log(1);");

      const built = await buildApp({
        env: createTestEnv({ serveFrontend: true, frontendDistDir: tmpDir })
      });
      app = built.app;

      const root = await app.inject({ method: "GET", url: "/" });
      assert.equal(root.statusCode, 200);
      assert.match(root.headers["content-type"] as string, /text\/html/);
      assert.match(root.body, /SPA/);

      const asset = await app.inject({ method: "GET", url: "/assets/app.js" });
      assert.equal(asset.statusCode, 200);
      assert.match(asset.headers["cache-control"] as string, /immutable/);

      const spaFallback = await app.inject({ method: "GET", url: "/rota/qualquer" });
      assert.equal(spaFallback.statusCode, 200);
      assert.match(spaFallback.body, /SPA/);

      const apiNotFound = await app.inject({ method: "GET", url: "/api/inexistente" });
      assert.equal(apiNotFound.statusCode, 404);
      assert.equal(apiNotFound.json().error, "Rota não encontrada.");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("exporta backup e restaura tudo tanto na configuração inicial quanto em instância ativa", async () => {
    await setup();
    await call("PATCH", "/api/settings", { org_name: "Empresa Backup", brand_color: "#047857" });
    const eq = (await call("POST", "/api/catalogs/equipments", { name: "Router Backup", patrimony: "PAT-BK-1" })).body
      .item;
    await call("POST", "/api/movements", {
      equipment_id: eq.id,
      equipment_name: eq.name,
      sector_name: "Redes",
      install_location: "Rack 1"
    });

    const backupRes = await app!.inject({
      method: "POST",
      url: "/api/backup",
      headers: authHeaders(cookie),
      payload: { password: "tecnico1-nova-senha-2026" }
    });
    assert.equal(backupRes.statusCode, 200);
    const backupBase64 = backupRes.rawPayload.toString("base64");
    await app!.close();
    app = null;

    // 1. Nova instância vazia: importa backup direto no setup inicial.
    const freshBuilt = await buildApp({
      env: createTestEnv({
        seedAdminName: undefined,
        seedAdminUsername: undefined,
        seedAdminPassword: undefined
      })
    });
    app = freshBuilt.app;

    const statusBefore = await app.inject({ method: "GET", url: "/api/auth/status" });
    assert.equal(statusBefore.json().needs_setup, true);

    const badRestore = await app.inject({
      method: "POST",
      url: "/api/backup/restore-initial",
      payload: { backup_base64: Buffer.from("arquivo invalido qualquer").toString("base64") }
    });
    assert.equal(badRestore.statusCode, 400);

    const initRestore = await app.inject({
      method: "POST",
      url: "/api/backup/restore-initial",
      payload: { backup_base64: backupBase64 }
    });
    assert.equal(initRestore.statusCode, 200);
    assert.equal(initRestore.json().restored_equipments, 1);
    assert.equal(initRestore.json().restored_movements, 1);

    // Segundo restore-initial deve ser bloqueado (já há usuários).
    const secondInitRestore = await app.inject({
      method: "POST",
      url: "/api/backup/restore-initial",
      payload: { backup_base64: backupBase64 }
    });
    assert.equal(secondInitRestore.statusCode, 409);

    const pubAfter = await app.inject({ method: "GET", url: "/api/settings/public" });
    assert.equal(pubAfter.json().settings.org_name, "Empresa Backup");
    assert.equal(pubAfter.json().settings.brand_color, "#047857");

    // Login com o usuário restaurado e criação de nova movimentação preserva sequência MOV-0002.
    const relogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "tecnico1", password: "tecnico1-nova-senha-2026" }
    });
    assert.equal(relogin.statusCode, 200);
    cookie = extractCookie(relogin.headers["set-cookie"]);

    const mov2 = await call("POST", "/api/movements", { ...baseMovement, equipment_name: "Cabo Novo" });
    assert.equal(mov2.status, 201);
    assert.equal(mov2.body.item.document_code, "MOV-0002");

    // 2. Restauração autenticada sobrescreve os dados atuais com segurança.
    const wrongPass = await call("POST", "/api/backup/restore", {
      password: "errada",
      backup_base64: backupBase64
    });
    assert.equal(wrongPass.status, 400);

    const restoreActive = await call("POST", "/api/backup/restore", {
      password: "tecnico1-nova-senha-2026",
      backup_base64: backupBase64
    });
    assert.equal(restoreActive.status, 200);
    const listAfter = await call("GET", "/api/movements?includeFinished=true");
    assert.equal(listAfter.body.items.length, 1);
  });

  it("vincula setor de origem e data real de recebimento no equipamento e valida devolução ao dono", async () => {
    await setup();

    const sec = await call("POST", "/api/catalogs/sectors", { name: "Recursos Didáticos" });
    assert.equal(sec.status, 201);
    const sectorId = sec.body.item.id as number;

    const receivedAt = "2026-10-15T14:30:00.000Z";
    const eqRes = await call("POST", "/api/catalogs/equipments", {
      name: "Projetor Sala 05",
      ownership_type: "terceiro",
      condition_status: "manutencao",
      origin_sector_id: sectorId,
      received_from: "Prof. João",
      received_at: receivedAt,
      reason: "Lâmpada fraca"
    });
    assert.equal(eqRes.status, 201);
    const eq = eqRes.body.item;
    assert.equal(eq.origin_sector_id, sectorId);
    assert.equal(eq.origin, "Recursos Didáticos");
    assert.equal(eq.received_at, receivedAt);

    // Não permite devolução anterior à data de recebimento na TI.
    const invalidReturn = await call("POST", `/api/catalogs/equipments/${eq.id}/return-to-owner`, {
      received_by: "Prof. João",
      returned_at: "2026-10-14T10:00:00.000Z"
    });
    assert.equal(invalidReturn.status, 400);

    // Permite devolução após o recebimento real e mantém data/recebedor gravados.
    const returnedAt = "2026-10-16T09:00:00.000Z";
    const okReturn = await call("POST", `/api/catalogs/equipments/${eq.id}/return-to-owner`, {
      received_by: "Prof. João",
      returned_at: returnedAt,
      notes: "Troca de cabo HDMI concluída"
    });
    assert.equal(okReturn.status, 200);
    assert.equal(okReturn.body.item.condition_status, "devolvido_dono");
    assert.equal(okReturn.body.item.owner_returned_at, returnedAt);
    assert.equal(okReturn.body.item.owner_received_by, "Prof. João");

    // Rejeita alteração retroativa de recebimento posterior à entrega ao dono.
    const badPatch = await call("PATCH", `/api/catalogs/equipments/${eq.id}`, {
      received_at: "2026-10-17T12:00:00.000Z"
    });
    assert.equal(badPatch.status, 400);
  });

  it("healthcheck retorna versão, CORS aceita mesma origem com SERVE_FRONTEND=true e backup automático rotaciona", async () => {
    const tmpBackupDir = fs.mkdtempSync(path.join(os.tmpdir(), "twcin-autobackup-"));
    try {
      const built = await buildApp({
        env: createTestEnv({
          appVersion: "1.0.0-test",
          serveFrontend: true
        })
      });
      app = built.app;
      const db = built.db;

      const health = await app.inject({ method: "GET", url: "/api/health" });
      assert.equal(health.statusCode, 200);
      assert.equal(health.json().ok, true);
      assert.equal(health.json().status, "ok");
      assert.equal(health.json().version, "1.0.0-test");

      // Em modo single-server (SERVE_FRONTEND=true), aceita Origin do mesmo Host (ex.: acesso pelo IP da LAN)
      const sameHostCors = await app.inject({
        method: "GET",
        url: "/api/settings/public",
        headers: {
          host: "192.168.1.50:3333",
          origin: "http://192.168.1.50:3333"
        }
      });
      assert.equal(sameHostCors.headers["access-control-allow-origin"], "http://192.168.1.50:3333");

      // Mas continua bloqueando origens externas arbitrárias
      const externalCors = await app.inject({
        method: "GET",
        url: "/api/settings/public",
        headers: {
          host: "192.168.1.50:3333",
          origin: "https://evil.example"
        }
      });
      assert.equal(externalCors.headers["access-control-allow-origin"], undefined);

      // Backup automático cria arquivo válido e mantém apenas os `retainCount` mais recentes
      const b1 = runScheduledBackup(db, tmpBackupDir, 2);
      assert.ok(fs.existsSync(b1.filePath));
      await new Promise((r) => setTimeout(r, 15));
      runScheduledBackup(db, tmpBackupDir, 2);
      await new Promise((r) => setTimeout(r, 15));
      const b3 = runScheduledBackup(db, tmpBackupDir, 2);
      assert.equal(b3.pruned, 1);

      const remaining = fs.readdirSync(tmpBackupDir).filter((f) => f.endsWith(".db"));
      assert.equal(remaining.length, 2);
    } finally {
      fs.rmSync(tmpBackupDir, { recursive: true, force: true });
    }
  });

  it("cadastra, edita e sincroniza categorias com vínculo automático e renomeação em equipamentos", async () => {
    await setup();

    const catRes = await call("POST", "/api/catalogs/categories", { name: "Notebook", is_default: true });
    assert.equal(catRes.status, 201);
    const catId = catRes.body.item.id as number;
    assert.equal(catRes.body.item.is_default, 1);

    const dupRes = await call("POST", "/api/catalogs/categories", { name: "notebook" });
    assert.equal(dupRes.status, 409);

    const eqById = await call("POST", "/api/catalogs/equipments", {
      name: "Latitude 5430",
      category_id: catId
    });
    assert.equal(eqById.status, 201);
    assert.equal(eqById.body.item.category_id, catId);
    assert.equal(eqById.body.item.category, "Notebook");

    const eqByName = await call("POST", "/api/catalogs/equipments", {
      name: "ThinkPad E14",
      category: "  notebook  "
    });
    assert.equal(eqByName.status, 201);
    assert.equal(eqByName.body.item.category_id, catId);
    assert.equal(eqByName.body.item.category, "Notebook");

    const renameRes = await call("PATCH", `/api/catalogs/categories/${catId}`, { name: "Notebooks" });
    assert.equal(renameRes.status, 200);
    assert.equal(renameRes.body.item.name, "Notebooks");

    const eqsAfterRename = await call("GET", "/api/catalogs/equipments");
    assert.equal(eqsAfterRename.status, 200);
    for (const eq of eqsAfterRename.body.items as Array<{ category_id: number; category: string }>) {
      assert.equal(eq.category_id, catId);
      assert.equal(eq.category, "Notebooks");
    }

    const syncCatRes = await call("POST", "/api/sync", {
      operations: [
        { op_id: "op-cat-1", type: "category.create", payload: { name: "Projetor", is_default: false } },
        { op_id: "op-cat-2", type: "category.create", payload: { name: "projetor", is_default: false } }
      ]
    });
    assert.equal(syncCatRes.status, 200);
    assert.equal(syncCatRes.body.results[0].status, "applied");
    assert.equal(syncCatRes.body.results[1].status, "applied");
    assert.equal(syncCatRes.body.results[0].record.id, syncCatRes.body.results[1].record.id);
    assert.ok(
      (syncCatRes.body.snapshot.catalog_categories as Array<{ name: string }>).some((c) => c.name === "Projetor")
    );

    const deactivate = await call("PATCH", `/api/catalogs/categories/${catId}`, { active: false });
    assert.equal(deactivate.status, 200);
    const activeOnly = await call("GET", "/api/catalogs/categories");
    assert.equal(
      (activeOnly.body.items as Array<{ id: number }>).some((c) => c.id === catId),
      false
    );
    const withInactive = await call("GET", "/api/catalogs/categories?includeInactive=true");
    assert.equal(
      (withInactive.body.items as Array<{ id: number }>).some((c) => c.id === catId),
      true
    );
  });

  it("falha em porta ocupada no modo serviço e faz fallback automático no modo portátil", async () => {
    const blocker = net.createServer();
    await new Promise<void>((resolve, reject) => {
      blocker.once("error", reject);
      blocker.listen(0, "127.0.0.1", () => resolve());
    });

    const address = blocker.address();
    assert.ok(address && typeof address === "object");
    const busyPort = address.port;

    const failFastApp = (await buildApp({ env: createTestEnv({ port: busyPort }) })).app;
    try {
      await assert.rejects(
        () =>
          listenWithPortPolicy(failFastApp, {
            port: busyPort,
            host: "127.0.0.1",
            autoFallback: false,
            envFilePath: "twcin.env"
          }),
        (err: unknown) => {
          const e = err as Error & { code?: string };
          assert.equal(e.code, "EADDRINUSE");
          assert.match(e.message, /já está sendo usada/);
          assert.match(e.message, /twcin\.env/);
          return true;
        }
      );

      const fallbackApp = (await buildApp({ env: createTestEnv({ port: busyPort }) })).app;
      app = fallbackApp;

      const bound = await listenWithPortPolicy(fallbackApp, {
        port: busyPort,
        host: "127.0.0.1",
        autoFallback: true
      });
      assert.ok(bound.port > busyPort);
      assert.equal(bound.fallbackFrom, busyPort);
    } finally {
      await failFastApp.close();
      await new Promise<void>((resolve, reject) => {
        blocker.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it("bloqueia rotas mutáveis autenticadas sem X-CSRF-Token válido ou com cookie forjado", async () => {
    await setup();
    const sessionOnly = cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("twcin_session="))!;
    assert.ok(sessionOnly);

    const noHeader = await app!.inject({
      method: "POST",
      url: "/api/catalogs/sectors",
      headers: { cookie },
      payload: { name: "Sem CSRF" }
    });
    assert.equal(noHeader.statusCode, 403);
    assert.equal(noHeader.json().code, "CSRF_INVALID");

    const invalidHeader = await app!.inject({
      method: "PATCH",
      url: "/api/settings",
      headers: { cookie, "x-csrf-token": "token-invalido" },
      payload: { org_name: "Invasão" }
    });
    assert.equal(invalidHeader.statusCode, 403);
    assert.equal(invalidHeader.json().code, "CSRF_INVALID");

    const forgedUnsigned = `${"a".repeat(48)}.${"b".repeat(64)}`;
    const cookieTossing = await app!.inject({
      method: "POST",
      url: "/api/backup",
      headers: {
        cookie: `${sessionOnly}; twcin_csrf=${forgedUnsigned}`,
        "x-csrf-token": forgedUnsigned
      },
      payload: { password: "tecnico1-nova-senha-2026" }
    });
    assert.equal(cookieTossing.statusCode, 403);
    assert.equal(cookieTossing.json().code, "CSRF_INVALID");

    // Reemissão via /api/auth/csrf para sessão existente funciona normalmente
    const csrfRes = await app!.inject({
      method: "GET",
      url: "/api/auth/csrf",
      headers: { cookie: sessionOnly }
    });
    assert.equal(csrfRes.statusCode, 200);
    const csrfToken = csrfRes.json().csrf_token as string;
    assert.ok(csrfToken.includes("."));

    const allowed = await app!.inject({
      method: "POST",
      url: "/api/catalogs/sectors",
      headers: {
        cookie: `${sessionOnly}; twcin_csrf=${csrfToken}`,
        "x-csrf-token": csrfToken
      },
      payload: { name: "Com CSRF" }
    });
    assert.equal(allowed.statusCode, 201);

    const logoutRes = await app!.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: authHeaders(cookie)
    });
    assert.equal(logoutRes.statusCode, 200);
    const setCookies = ([] as string[]).concat(logoutRes.headers["set-cookie"] || []);
    assert.ok(setCookies.some((c) => c.startsWith("twcin_csrf=;")));
  });
});

describe("twCIN API — fluxo operacional v2", () => {
  let app: FastifyInstance | null = null;
  let cookie = "";

  async function setup() {
    const built = await buildApp({ env: createTestEnv(), globalRateLimitMax: 1000 });
    app = built.app;
    cookie = await loginAndCompleteFirstPassword(app, "tecnico1", "test-password-123", "tecnico1-nova-senha-2026");
    return built;
  }

  async function call(method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) {
    const res = await app!.inject({ method, url, headers: authHeaders(cookie), payload: payload as any });
    return { status: res.statusCode, body: res.json() };
  }

  afterEach(async () => {
    if (app) {
      await app.close();
      app = null;
    }
  });

  it("migra banco v3 legado (empréstimo, instalação fixa e terceiros) preservando 100% dos dados", () => {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(`
        CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);
        INSERT INTO schema_migrations VALUES (1,'esquema-base','2026-01-01T00:00:00.000Z'),
          (2,'perfis-usuario','2026-01-01T00:00:00.000Z'),
          (3,'setor-origem-recebimento','2026-01-01T00:00:00.000Z');
        CREATE TABLE users (
          id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL, username TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, role TEXT NOT NULL DEFAULT 'admin',
          must_change_password INTEGER NOT NULL DEFAULT 0, token_version INTEGER NOT NULL DEFAULT 1,
          last_login_at TEXT, password_changed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE catalog_sectors (
          id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE,
          is_default INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE catalog_locations (
          id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE,
          sector_id INTEGER, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
        );
        CREATE TABLE catalog_equipments (
          id INTEGER PRIMARY KEY AUTOINCREMENT, client_uuid TEXT, name TEXT NOT NULL, patrimony TEXT UNIQUE,
          category TEXT NOT NULL DEFAULT '', ownership_type TEXT NOT NULL DEFAULT 'proprio_ti',
          condition_status TEXT NOT NULL DEFAULT 'disponivel', origin_sector_id INTEGER,
          origin TEXT NOT NULL DEFAULT '', received_from TEXT NOT NULL DEFAULT '', received_at TEXT,
          reason TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
          version INTEGER NOT NULL DEFAULT 1, created_by_id INTEGER, created_by_name TEXT NOT NULL DEFAULT '',
          updated_by_id INTEGER, updated_by_name TEXT NOT NULL DEFAULT '',
          owner_returned_at TEXT, owner_received_by TEXT NOT NULL DEFAULT '', owner_returned_by_name TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE movements (
          id INTEGER PRIMARY KEY AUTOINCREMENT, client_uuid TEXT NOT NULL UNIQUE, document_code TEXT NOT NULL UNIQUE,
          movement_type TEXT NOT NULL DEFAULT 'emprestimo', equipment_id INTEGER, equipment_name TEXT NOT NULL,
          patrimony TEXT NOT NULL DEFAULT '', sector_id INTEGER, sector_name TEXT NOT NULL,
          install_location TEXT NOT NULL DEFAULT '', received_by TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'ativo', version INTEGER NOT NULL DEFAULT 1,
          out_at TEXT NOT NULL, due_at TEXT, returned_at TEXT,
          registered_by_id INTEGER, registered_by_name TEXT NOT NULL,
          returned_to_id INTEGER, returned_to_name TEXT,
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, user_name TEXT NOT NULL,
          action TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER, summary TEXT NOT NULL,
          before_json TEXT, after_json TEXT, ip_address TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
        );
        CREATE TABLE revoked_sessions (jti TEXT PRIMARY KEY, expires_at TEXT NOT NULL);

        INSERT INTO users (full_name, username, password_hash, created_at, updated_at)
        VALUES ('Técnico A', 'teca', 'hash', '2026-01-01T10:00:00.000Z', '2026-01-01T10:00:00.000Z');
        INSERT INTO catalog_sectors (name, created_at, updated_at)
        VALUES ('Recursos Didáticos', '2026-01-01T10:00:00.000Z', '2026-01-01T10:00:00.000Z');
        INSERT INTO catalog_equipments (
          client_uuid, name, ownership_type, condition_status, origin_sector_id, origin, received_from,
          received_at, reason, created_by_id, created_by_name, created_at, updated_at
        ) VALUES (
          '11111111-1111-4111-8111-111111111111', 'PC Sala 04', 'terceiro', 'manutencao', 1,
          'Recursos Didáticos', 'Carlos', '2026-02-01T08:00:00.000Z', 'Não liga', 1, 'Técnico A',
          '2026-02-01T08:00:00.000Z', '2026-02-01T08:00:00.000Z'
        );
        INSERT INTO movements (
          client_uuid, document_code, movement_type, equipment_name, sector_id, sector_name,
          install_location, received_by, status, out_at, returned_at, registered_by_id, registered_by_name,
          created_at, updated_at
        ) VALUES
          ('22222222-2222-4222-8222-222222222222', 'MOV-0001', 'emprestimo', 'Projetor A', 1, 'Recursos Didáticos',
           'Sala 2', 'Ana', 'ativo', '2026-02-02T09:00:00.000Z', NULL, 1, 'Técnico A', '2026-02-02T09:00:00.000Z', '2026-02-02T09:00:00.000Z'),
          ('33333333-3333-4333-8333-333333333333', 'MOV-0002', 'instalacao_fixa', 'Switch B', 1, 'Recursos Didáticos',
           'Rack', 'Ana', 'fixo', '2026-02-03T09:00:00.000Z', NULL, 1, 'Técnico A', '2026-02-03T09:00:00.000Z', '2026-02-03T09:00:00.000Z');
      `);

      runMigrations(db);

      const m1 = db.prepare("SELECT * FROM movements WHERE document_code = 'MOV-0001'").get() as any;
      assert.equal(m1.movement_type, "saida");
      assert.equal(m1.is_permanent, 0);
      assert.equal(m1.status, "em_uso");
      assert.equal(m1.destination_name, "Recursos Didáticos");

      const m2 = db.prepare("SELECT * FROM movements WHERE document_code = 'MOV-0002'").get() as any;
      assert.equal(m2.movement_type, "saida");
      assert.equal(m2.is_permanent, 1);
      assert.equal(m2.status, "em_uso");

      const m3 = db.prepare("SELECT * FROM movements WHERE equipment_name = 'PC Sala 04'").get() as any;
      assert.ok(m3, "equipamento de terceiro migrado para entrada no TI");
      assert.equal(m3.movement_type, "entrada");
      assert.equal(m3.status, "em_manutencao");
      assert.equal(m3.origin_name, "Recursos Didáticos");
      assert.equal(m3.reason, "Não liga");

      const eventCount = (db.prepare("SELECT COUNT(*) c FROM movement_events").get() as { c: number }).c;
      assert.equal(eventCount, 3);
    } finally {
      db.close();
    }
  });

  it("executa ciclo completo de Entrada sem cadastro prévio, etapas, nota, devolução e encaminhamento vinculado", async () => {
    await setup();

    // Entrada sem equipment_id nem patrimônio
    const createRes = await call("POST", "/api/movements", {
      movement_type: "entrada",
      equipment_name: "Computador Sala 203",
      category: "Computador",
      origin_name: "Recursos Didáticos",
      origin_location: "Sala 203",
      contact_person: "Marcos",
      reason: "Sem sinal de vídeo em aula"
    });
    assert.equal(createRes.status, 201);
    const mov = createRes.body.item;
    assert.equal(mov.movement_type, "entrada");
    assert.equal(mov.status, "recebido");
    assert.equal(mov.equipment_id, null);
    assert.equal(mov.destination_name, "Setor de TI");

    // Evolui etapas na mesma movimentação
    const ev1 = await call("POST", `/api/movements/${mov.id}/events`, {
      status: "em_manutencao",
      note: "Memória RAM oxidada; efetuada limpeza",
      expected_version: mov.version
    });
    assert.equal(ev1.status, 200);
    assert.equal(ev1.body.item.status, "em_manutencao");

    const ev2 = await call("POST", `/api/movements/${mov.id}/events`, {
      status: "pronto",
      note: "Testado 30 min em bancada",
      expected_version: ev1.body.item.version
    });
    assert.equal(ev2.status, 200);
    assert.equal(ev2.body.item.status, "pronto");

    // Devolução para o departamento de origem
    const completeRes = await call("POST", `/api/movements/${mov.id}/complete`, {
      outcome: "devolvido",
      return_person: "Marcos",
      return_destination: "Recursos Didáticos",
      note: "Entregue funcionando",
      expected_version: ev2.body.item.version
    });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.item.status, "devolvido");
    assert.equal(completeRes.body.item.return_person, "Marcos");

    const detail = await call("GET", `/api/movements/${mov.id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.events.length, 4);

    // Nova entrada + encaminhamento criando movimentação filha vinculada
    const ent2 = (
      await call("POST", "/api/movements", {
        movement_type: "entrada",
        equipment_name: "Projetor Epson X49",
        patrimony: "PAT-550",
        origin_name: "Coordenação",
        reason: "Lâmpada queimada"
      })
    ).body.item;

    const fwdRes = await call("POST", `/api/movements/${ent2.id}/complete`, {
      outcome: "encaminhado",
      return_destination: "Assistência Externa",
      note: "Enviado para troca de lâmpada",
      followup: {
        movement_type: "transferencia",
        equipment_name: ent2.equipment_name,
        patrimony: ent2.patrimony,
        origin_name: "Setor de TI",
        destination_name: "Assistência Externa",
        reason: "Orçamento de lâmpada"
      }
    });
    assert.equal(fwdRes.status, 200);
    assert.equal(fwdRes.body.item.status, "encaminhado");
    assert.ok(fwdRes.body.followup);
    assert.equal(fwdRes.body.followup.parent_movement_id, ent2.id);

    const ent2Detail = await call("GET", `/api/movements/${ent2.id}`);
    assert.equal(ent2Detail.body.related_movements.length, 1);
    assert.equal(ent2Detail.body.related_movements[0].id, fwdRes.body.followup.id);
  });

  it("suporta agendamentos, reagendamento, confirmação com data efetiva distinta, cancelamento, transferências e filtros", async () => {
    await setup();

    // Agendamento futuro
    const sched = (
      await call("POST", "/api/movements", {
        movement_type: "saida",
        equipment_name: "Caixa de Som Auditório",
        destination_name: "Eventos",
        reason: "Formatura",
        status: "agendado",
        scheduled_at: "2026-12-20T09:00:00.000Z"
      })
    ).body.item;
    assert.equal(sched.status, "agendado");
    assert.equal(sched.scheduled_at, "2026-12-20T09:00:00.000Z");

    // Reagendamento
    const resched = await call("PATCH", `/api/movements/${sched.id}`, {
      scheduled_at: "2026-12-21T10:00:00.000Z",
      out_at: "2026-12-21T10:00:00.000Z",
      event_note: "Evento adiado 1 dia"
    });
    assert.equal(resched.status, 200);
    assert.equal(resched.body.item.scheduled_at, "2026-12-21T10:00:00.000Z");

    // Confirmação com data efetiva diferente da prevista
    const confirmed = await call("POST", `/api/movements/${sched.id}/confirm`, {
      occurred_at: "2026-12-22T08:30:00.000Z",
      contact_person: "Júlia",
      note: "Retirado no dia seguinte"
    });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.body.item.status, "em_uso");
    assert.equal(confirmed.body.item.scheduled_at, "2026-12-21T10:00:00.000Z");
    assert.equal(confirmed.body.item.out_at, "2026-12-22T08:30:00.000Z");

    // Agendamento cancelado
    const toCancel = (
      await call("POST", "/api/movements", {
        movement_type: "entrada",
        equipment_name: "Monitor Sala 5",
        origin_name: "Secretaria",
        status: "agendado",
        scheduled_at: "2026-12-25T14:00:00.000Z"
      })
    ).body.item;
    const cancelled = await call("POST", `/api/movements/${toCancel.id}/complete`, {
      outcome: "cancelado",
      cancel_reason: "Problema resolvido reiniciando"
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.item.status, "cancelado");

    // Transferência direta sem inventário prévio
    const transfer = await call("POST", "/api/movements", {
      movement_type: "transferencia",
      equipment_name: "Impressora Laser HP",
      serial_number: "SN-998877",
      origin_name: "Secretaria",
      destination_name: "Financeiro",
      reason: "Remanejamento definitivo"
    });
    assert.equal(transfer.status, 201);
    assert.equal(transfer.body.item.status, "concluido");

    // Filtros por tipo, motivo e número de série
    const bySerial = await call("GET", "/api/movements?includeFinished=true&search=SN-998877");
    assert.equal(bySerial.body.items.length, 1);
    assert.equal(bySerial.body.items[0].movement_type, "transferencia");

    const byReason = await call("GET", "/api/movements?includeFinished=true&search=Formatura");
    assert.equal(byReason.body.items.length, 1);
    assert.equal(byReason.body.items[0].id, sched.id);

    // Sync batch com movement.confirm, movement.add_event, movement.complete e snapshot com movement_events
    const entSync = (
      await call("POST", "/api/movements", {
        movement_type: "entrada",
        equipment_name: "Notebook Sync",
        origin_name: "Biblioteca",
        status: "agendado",
        scheduled_at: "2026-12-28T09:00:00.000Z"
      })
    ).body.item;
    const syncRes = await call("POST", "/api/sync", {
      operations: [
        { op_id: "c1", type: "movement.confirm", entity_id: entSync.id, payload: { occurred_at: "2026-12-28T10:00:00.000Z" } },
        { op_id: "e1", type: "movement.add_event", entity_id: entSync.id, payload: { status: "em_analise", note: "Verificando SSD" } },
        { op_id: "f1", type: "movement.complete", entity_id: entSync.id, payload: { outcome: "devolvido", completed_at: "2026-12-28T15:00:00.000Z", return_person: "Bia" } }
      ]
    });
    assert.equal(syncRes.status, 200);
    assert.deepEqual(
      syncRes.body.results.map((r: { status: string }) => r.status),
      ["applied", "applied", "applied"]
    );
    assert.ok(Array.isArray(syncRes.body.snapshot.movement_events));
    assert.ok(syncRes.body.snapshot.movement_events.some((ev: { movement_id: number }) => ev.movement_id === entSync.id));
  });

  it("redefine a senha do usuário admin via ADMIN_RESET_PASSWORD no startup", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "twcin-reset-"));
    const dbFile = path.join(tmpDir, "twcin.db");
    const envBase: EnvConfig = {
      port: 0,
      host: "127.0.0.1",
      corsOrigin: "http://localhost:5173",
      cookieSecure: false,
      jwtSecret: "reset-secret-super-seguro-32-caracteres",
      dbPath: dbFile
    };

    const first = await buildApp({ env: envBase });
    const setupRes = await first.app.inject({
      method: "POST",
      url: "/api/auth/setup",
      payload: { full_name: "Admin TI", username: "admin", password: "SenhaAntiga123" }
    });
    assert.equal(setupRes.statusCode, 201);
    const oldCookie = setupRes.headers["set-cookie"] as string;
    await first.app.close();

    const second = await buildApp({
      env: { ...envBase, adminResetPassword: "NovaSenhaTemp456" }
    });

    // Token antigo foi invalidado pelo incremento de token_version
    const staleMe = await second.app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: oldCookie }
    });
    assert.equal(staleMe.statusCode, 401);

    // Senha antiga falha, nova senha funciona e exige troca no login
    const failOld = await second.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "admin", password: "SenhaAntiga123" }
    });
    assert.equal(failOld.statusCode, 401);

    const okNew = await second.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "admin", password: "NovaSenhaTemp456" }
    });
    assert.equal(okNew.statusCode, 200);
    assert.equal(okNew.json().user.must_change_password, true);

    await second.app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("migra banco v1.1.0 (v4 catalogo-categorias) para v5 operacional e v6 permissoes preservando dados", async () => {
    const { runMigrations } = await import("../src/db/migrations/index.js");
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(`
        CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);
        CREATE TABLE users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          full_name TEXT NOT NULL,
          username TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          active INTEGER NOT NULL DEFAULT 1,
          role TEXT NOT NULL DEFAULT 'admin',
          must_change_password INTEGER NOT NULL DEFAULT 0,
          token_version INTEGER NOT NULL DEFAULT 1,
          last_login_at TEXT,
          password_changed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE catalog_categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE,
          is_default INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE catalog_sectors (
          id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE,
          is_default INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE catalog_locations (
          id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE,
          sector_id INTEGER, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
        );
        CREATE TABLE catalog_equipments (
          id INTEGER PRIMARY KEY AUTOINCREMENT, client_uuid TEXT, name TEXT NOT NULL, patrimony TEXT UNIQUE,
          category_id INTEGER, category TEXT NOT NULL DEFAULT '', ownership_type TEXT NOT NULL DEFAULT 'proprio_ti',
          condition_status TEXT NOT NULL DEFAULT 'disponivel', origin_sector_id INTEGER, origin TEXT NOT NULL DEFAULT '',
          received_from TEXT NOT NULL DEFAULT '', received_at TEXT, reason TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
          active INTEGER NOT NULL DEFAULT 1, version INTEGER NOT NULL DEFAULT 1,
          created_by_id INTEGER, created_by_name TEXT NOT NULL DEFAULT '', updated_by_id INTEGER, updated_by_name TEXT NOT NULL DEFAULT '',
          owner_returned_at TEXT, owner_received_by TEXT NOT NULL DEFAULT '', owner_returned_by_name TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE movements (
          id INTEGER PRIMARY KEY AUTOINCREMENT, client_uuid TEXT NOT NULL UNIQUE, document_code TEXT NOT NULL UNIQUE,
          movement_type TEXT NOT NULL DEFAULT 'emprestimo', equipment_id INTEGER, equipment_name TEXT NOT NULL,
          patrimony TEXT NOT NULL DEFAULT '', sector_id INTEGER, sector_name TEXT NOT NULL DEFAULT '',
          install_location TEXT NOT NULL DEFAULT '', received_by TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'ativo', due_at TEXT, version INTEGER NOT NULL DEFAULT 1,
          out_at TEXT NOT NULL, returned_at TEXT, registered_by_id INTEGER, registered_by_name TEXT NOT NULL,
          returned_to_id INTEGER, returned_to_name TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, user_name TEXT NOT NULL, action TEXT NOT NULL,
          entity TEXT NOT NULL, entity_id INTEGER, summary TEXT NOT NULL, before_json TEXT, after_json TEXT,
          ip_address TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
        );
        CREATE TABLE revoked_sessions (jti TEXT PRIMARY KEY, expires_at TEXT NOT NULL);
      `);
      const now = "2026-11-11T10:00:00.000Z";
      for (const [v, n] of [
        [1, "esquema-base"],
        [2, "perfis-usuario"],
        [3, "setor-origem-recebimento"],
        [4, "catalogo-categorias"]
      ] as const) {
        db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(v, n, now);
      }
      db.prepare(`
        INSERT INTO users (full_name, username, password_hash, active, role, created_at, updated_at)
        VALUES ('Admin Principal', 'admin', 'hash', 1, 'admin', ?, ?),
               ('Auxiliar TI', 'auxiliar', 'hash', 1, 'tecnico', ?, ?)
      `).run(now, now, now, now);
      db.prepare("INSERT INTO catalog_categories (name, is_default, active, created_at, updated_at) VALUES ('Projetor', 0, 1, ?, ?)").run(now, now);
      db.prepare(`
        INSERT INTO movements (client_uuid, document_code, movement_type, equipment_name, patrimony, sector_name, install_location, received_by, status, out_at, registered_by_id, registered_by_name, created_at, updated_at)
        VALUES ('uuid-v110', 'MOV-0050', 'emprestimo', 'Projetor Epson', 'PAT-50', 'Auditório', 'Palco', 'Carlos', 'ativo', ?, 1, 'Admin Principal', ?, ?)
      `).run(now, now, now);

      runMigrations(db);

      const versions = (db.prepare("SELECT version FROM schema_migrations ORDER BY version").all() as Array<{ version: number }>).map((r) => r.version);
      assert.deepEqual(versions, [1, 2, 3, 4, 5, 6, 7]);

      const mov = db.prepare("SELECT movement_type, status FROM movements WHERE document_code = 'MOV-0050'").get() as {
        movement_type: string;
        status: string;
      };
      assert.equal(mov.movement_type, "saida");
      assert.equal(mov.status, "em_uso");

      const aux = db.prepare("SELECT permissions_json FROM users WHERE username = 'auxiliar'").get() as { permissions_json: string };
      const parsedAux = JSON.parse(aux.permissions_json) as Record<string, boolean>;
      assert.equal(parsedAux.movimentacoes, true);
      assert.equal(parsedAux.equipe, false);
      assert.equal(parsedAux.backup, false);
    } finally {
      db.close();
    }
  });

  it("aplica permissões Acesso: por área, protege @admin, salva novas configs de Instituição e retorna status de backup", async () => {
    const tmpBackupDir = fs.mkdtempSync(path.join(os.tmpdir(), "twcin-bkp-status-"));
    try {
      const built = await buildApp({
        env: createTestEnv({
          seedAdminUsername: undefined,
          seedAdminPassword: undefined,
          backupDir: tmpBackupDir,
          autoBackupHours: 12,
          autoBackupRetain: 7
        }),
        globalRateLimitMax: 1000
      });
      app = built.app;

      const setupRes = await app.inject({
        method: "POST",
        url: "/api/auth/setup",
        payload: { username: "admin", password: "AdminPassword123" }
      });
      assert.equal(setupRes.statusCode, 201);
      assert.equal(setupRes.json().user.full_name, "Administrador");
      assert.equal(setupRes.json().user.permissions.backup, true);
      const adminCookie = extractCookie(setupRes.headers["set-cookie"]);
      const adminId = setupRes.json().user.id as number;

      // Protege @admin contra desativação, alteração de username ou remoção de permissões
      for (const badPayload of [
        { active: false },
        { username: "outroadmin" },
        { role: "tecnico" },
        { permissions: { equipe: false } }
      ]) {
        const res = await app.inject({
          method: "PATCH",
          url: `/api/users/${adminId}`,
          headers: authHeaders(adminCookie),
          payload: badPayload
        });
        assert.equal(res.statusCode, 400);
      }

      // Salva novas configurações de Instituição e valida status de backup
      const patchSettings = await app.inject({
        method: "PATCH",
        url: "/api/settings",
        headers: authHeaders(adminCookie),
        payload: {
          org_address: "Bloco Central, Sala TI-02",
          loan_term_text: "Termo customizado de empréstimo.",
          entry_term_text: "Termo customizado de entrada.",
          due_alert_days: 3
        }
      });
      assert.equal(patchSettings.statusCode, 200);
      assert.equal(patchSettings.json().settings.org_address, "Bloco Central, Sala TI-02");
      assert.equal(patchSettings.json().settings.due_alert_days, 3);

      runScheduledBackup(built.db, tmpBackupDir, 7);
      const bkpStatus = await app.inject({
        method: "GET",
        url: "/api/backup/status",
        headers: authHeaders(adminCookie)
      });
      assert.equal(bkpStatus.statusCode, 200);
      assert.equal(bkpStatus.json().status.enabled, true);
      assert.equal(bkpStatus.json().status.total_files, 1);

      // Cria usuário limitado somente com Movimentações
      const createLimited = await app.inject({
        method: "POST",
        url: "/api/users",
        headers: authHeaders(adminCookie),
        payload: {
          full_name: "Operador Balcão",
          username: "balcao",
          password: "SenhaOperador2026",
          must_change_password: false,
          permissions: {
            painel: true,
            movimentacoes: true,
            calendario: false,
            inventario: false,
            cadastros: false,
            equipe: false,
            auditoria: false,
            instituicao: false,
            backup: false
          }
        }
      });
      assert.equal(createLimited.statusCode, 201);
      const limitedId = createLimited.json().item.id as number;

      const loginLimited = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { username: "balcao", password: "SenhaOperador2026" }
      });
      assert.equal(loginLimited.statusCode, 200);
      const limitedCookie = extractCookie(loginLimited.headers["set-cookie"]);

      for (const [method, url, payload] of [
        ["GET", "/api/users", undefined],
        ["GET", "/api/audit", undefined],
        ["GET", "/api/backup/status", undefined],
        ["PATCH", "/api/settings", { org_name: "Bloqueado" }],
        ["POST", "/api/backup", { password: "SenhaOperador2026" }],
        ["POST", "/api/catalogs/equipments", { name: "Sem Permissao" }],
        ["POST", "/api/catalogs/categories", { name: "Sem Permissao" }]
      ] as const) {
        const denied = await app.inject({ method, url, headers: authHeaders(limitedCookie), payload });
        assert.equal(denied.statusCode, 403, `${method} ${url}`);
      }

      // Sync batch bloqueia operation sem permissão sem quebrar o lote
      const syncDenied = await app.inject({
        method: "POST",
        url: "/api/sync",
        headers: authHeaders(limitedCookie),
        payload: { operations: [{ op_id: "op-denied-eq", type: "equipment.create", payload: { name: "Teste" } }] }
      });
      assert.equal(syncDenied.statusCode, 200);
      assert.equal(syncDenied.json().results[0].status, "error");
      assert.equal(syncDenied.json().snapshot.users.length, 0);

      // Movimentação é permitida
      const allowedMov = await app.inject({
        method: "POST",
        url: "/api/movements",
        headers: authHeaders(limitedCookie),
        payload: { movement_type: "entrada", equipment_name: "Monitor Balcão", reason: "Teste" }
      });
      assert.equal(allowedMov.statusCode, 201);

      // Admin libera auditoria e instituicao -> token antigo é invalidado, após novo login passa a ter 200
      const grantRes = await app.inject({
        method: "PATCH",
        url: `/api/users/${limitedId}`,
        headers: authHeaders(adminCookie),
        payload: { permissions: { auditoria: true, instituicao: true } }
      });
      assert.equal(grantRes.statusCode, 200);

      const staleCheck = await app.inject({
        method: "GET",
        url: "/api/audit",
        headers: authHeaders(limitedCookie)
      });
      assert.equal(staleCheck.statusCode, 401);

      const relogin = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { username: "balcao", password: "SenhaOperador2026" }
      });
      const updatedCookie = extractCookie(relogin.headers["set-cookie"]);
      const auditAllowed = await app.inject({
        method: "GET",
        url: "/api/audit",
        headers: authHeaders(updatedCookie)
      });
      assert.equal(auditAllowed.statusCode, 200);
    } finally {
      fs.rmSync(tmpBackupDir, { recursive: true, force: true });
    }
  });

  it("suporta DELETE completo (CRUD) em cadastros, inventário, movimentações e equipe com integridade e auditoria", async () => {
    const built = await buildApp({ env: createTestEnv({ seedAdminUsername: undefined, seedAdminPassword: undefined }), globalRateLimitMax: 1000 });
    app = built.app;
    const setupRes = await app.inject({
      method: "POST",
      url: "/api/auth/setup",
      payload: { username: "admin", password: "AdminPassword123" }
    });
    assert.equal(setupRes.statusCode, 201);
    const cookie = extractCookie(setupRes.headers["set-cookie"]);
    const adminId = setupRes.json().user.id as number;

    // 1. Cria setor, categoria e local
    const secRes = await app.inject({
      method: "POST",
      url: "/api/catalogs/sectors",
      headers: authHeaders(cookie),
      payload: { name: "Setor Temporário" }
    });
    assert.equal(secRes.statusCode, 201);
    const secId = secRes.json().item.id as number;

    const catRes = await app.inject({
      method: "POST",
      url: "/api/catalogs/categories",
      headers: authHeaders(cookie),
      payload: { name: "Categoria Temporária" }
    });
    assert.equal(catRes.statusCode, 201);
    const catId = catRes.json().item.id as number;

    const locRes = await app.inject({
      method: "POST",
      url: "/api/catalogs/locations",
      headers: authHeaders(cookie),
      payload: { name: "Sala Temporária", sector_id: secId }
    });
    assert.equal(locRes.statusCode, 201);
    const locId = locRes.json().item.id as number;

    // 2. Cria equipamento e movimentação de saída vinculada
    const eqRes = await app.inject({
      method: "POST",
      url: "/api/catalogs/equipments",
      headers: authHeaders(cookie),
      payload: {
        name: "Notebook CRUD",
        patrimony: "PAT-CRUD-01",
        category_id: catId,
        origin_sector_id: secId,
        ownership_type: "proprio_ti",
        condition_status: "disponivel"
      }
    });
    assert.equal(eqRes.statusCode, 201);
    const eqId = eqRes.json().item.id as number;

    const movRes = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie),
      payload: {
        movement_type: "saida",
        equipment_id: eqId,
        equipment_name: "Notebook CRUD",
        destination_sector_id: secId,
        destination_name: "Setor Temporário",
        reason: "Teste de exclusão"
      }
    });
    assert.equal(movRes.statusCode, 201);
    const movId = movRes.json().item.id as number;

    // Bloqueia exclusão do equipamento enquanto estiver fora em movimentação aberta
    const blockedDelEq = await app.inject({
      method: "DELETE",
      url: `/api/catalogs/equipments/${eqId}`,
      headers: authHeaders(cookie)
    });
    assert.equal(blockedDelEq.statusCode, 409);

    // Excluir movimentação aberta restaura situação do equipamento para disponível
    const delMov = await app.inject({
      method: "DELETE",
      url: `/api/movements/${movId}`,
      headers: authHeaders(cookie)
    });
    assert.equal(delMov.statusCode, 200);
    assert.equal(delMov.json().deleted, true);

    const eqAfterMovDel = await app.inject({
      method: "GET",
      url: `/api/catalogs/equipments/${eqId}`,
      headers: authHeaders(cookie)
    });
    assert.equal(eqAfterMovDel.statusCode, 200);
    assert.equal(eqAfterMovDel.json().item.condition_status, "disponivel");

    // Exclui local, setor, categoria e equipamento sem quebrar FKs
    for (const url of [
      `/api/catalogs/locations/${locId}`,
      `/api/catalogs/sectors/${secId}`,
      `/api/catalogs/categories/${catId}`,
      `/api/catalogs/equipments/${eqId}`
    ]) {
      const delRes = await app.inject({ method: "DELETE", url, headers: authHeaders(cookie) });
      assert.equal(delRes.statusCode, 200, url);
      assert.equal(delRes.json().deleted, true);
    }

    // Protege @admin contra exclusão e permite excluir usuário secundário
    const delAdmin = await app.inject({
      method: "DELETE",
      url: `/api/users/${adminId}`,
      headers: authHeaders(cookie)
    });
    assert.equal(delAdmin.statusCode, 400);

    const userRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: authHeaders(cookie),
      payload: {
        full_name: "Usuário Temporário",
        username: "temporario",
        password: "TempPassword123",
        must_change_password: false
      }
    });
    assert.equal(userRes.statusCode, 201);
    const tempUserId = userRes.json().item.id as number;

    const delTempUser = await app.inject({
      method: "DELETE",
      url: `/api/users/${tempUserId}`,
      headers: authHeaders(cookie)
    });
    assert.equal(delTempUser.statusCode, 200);
    assert.equal(delTempUser.json().deleted, true);

    // Registra trilha DELETE em audit_logs
    const auditDel = await app.inject({
      method: "GET",
      url: "/api/audit?action=DELETE&limit=20",
      headers: authHeaders(cookie)
    });
    assert.equal(auditDel.statusCode, 200);
    const entities = (auditDel.json().items as Array<{ entity: string }>).map((i) => i.entity);
    for (const expectedEntity of ["movement", "catalog_location", "catalog_sector", "catalog_category", "catalog_equipment", "user"]) {
      assert.ok(entities.includes(expectedEntity), `Esperava DELETE em audit_logs para ${expectedEntity}`);
    }
  });

  it("garante código MOV-XXXX monotônico após DELETE, integridade referencial no restore e índices v7", async () => {
    const built = await buildApp({
      env: createTestEnv({ seedAdminUsername: undefined, seedAdminPassword: undefined }),
      globalRateLimitMax: 1000
    });
    app = built.app;

    const setupRes = await app.inject({
      method: "POST",
      url: "/api/auth/setup",
      payload: { username: "admin", password: "AdminPassword123" }
    });
    assert.equal(setupRes.statusCode, 201);
    const cookie = extractCookie(setupRes.headers["set-cookie"]);

    // MOV-XXXX não reutiliza código excluído (monotônico via movement_code_seq)
    const m1 = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie),
      payload: { movement_type: "entrada", equipment_name: "Item A", reason: "Teste" }
    });
    assert.equal(m1.statusCode, 201);
    const code1 = m1.json().item.document_code as string;
    const id1 = m1.json().item.id as number;

    const m2 = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie),
      payload: { movement_type: "entrada", equipment_name: "Item B", reason: "Teste" }
    });
    assert.equal(m2.statusCode, 201);
    const code2 = m2.json().item.document_code as string;
    const id2 = m2.json().item.id as number;
    assert.notEqual(code1, code2);

    const del2 = await app.inject({ method: "DELETE", url: `/api/movements/${id2}`, headers: authHeaders(cookie) });
    assert.equal(del2.statusCode, 200);

    const m3 = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie),
      payload: { movement_type: "entrada", equipment_name: "Item C", reason: "Teste" }
    });
    assert.equal(m3.statusCode, 201);
    assert.notEqual(m3.json().item.document_code, code2, "Código MOV-XXXX excluído nunca deve ser reutilizado");
    assert.ok(m3.json().item.document_code > code2);

    // Encadeamento pai -> filho preservado no backup/restore com PRAGMA foreign_key_check
    const child = await app.inject({
      method: "POST",
      url: "/api/movements",
      headers: authHeaders(cookie),
      payload: {
        movement_type: "saida",
        equipment_name: "Item A",
        reason: "Encaminhamento",
        parent_movement_id: id1
      }
    });
    assert.equal(child.statusCode, 201);

    const bkpRes = await app.inject({
      method: "POST",
      url: "/api/backup",
      headers: authHeaders(cookie),
      payload: { password: "AdminPassword123" }
    });
    assert.equal(bkpRes.statusCode, 200);
    const bkpBase64 = Buffer.from(bkpRes.rawPayload).toString("base64");

    const restoreRes = await app.inject({
      method: "POST",
      url: "/api/backup/restore",
      headers: authHeaders(cookie),
      payload: { password: "AdminPassword123", backup_base64: bkpBase64 }
    });
    assert.equal(restoreRes.statusCode, 200);

    const fkErrors = built.db.prepare("PRAGMA foreign_key_check;").all();
    assert.equal(fkErrors.length, 0);
    const integrity = built.db.prepare("PRAGMA integrity_check;").get() as { integrity_check: string };
    assert.equal(integrity.integrity_check, "ok");

    // Unicidade case-insensitive no SQLite (setor)
    const dupSector = await app.inject({
      method: "POST",
      url: "/api/catalogs/sectors",
      headers: authHeaders(cookie),
      payload: { name: "Informatica" }
    });
    assert.equal(dupSector.statusCode, 201);
    assert.throws(() => {
      const now = new Date().toISOString();
      built.db
        .prepare("INSERT INTO catalog_sectors (name, is_default, active, created_at, updated_at) VALUES (?, 0, 1, ?, ?)")
        .run("INFORMATICA", now, now);
    });

    // Índices v7 criados
    const idxRows = built.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
      .all() as Array<{ name: string }>;
    const idxNames = idxRows.map((r) => r.name);
    for (const expectedIdx of [
      "idx_audit_action_id",
      "idx_audit_user_id",
      "idx_movements_patrimony_lower",
      "idx_users_username_nocase",
      "idx_equip_patrimony_nocase"
    ]) {
      assert.ok(idxNames.includes(expectedIdx), `Índice ${expectedIdx} deve existir`);
    }
  });
});
