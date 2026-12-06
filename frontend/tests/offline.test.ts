import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  applyLocalEquipmentCondition,
  clearAllLocalData,
  clearLocalDataForLogout,
  offlineDb
} from "../src/offline/db";
import {
  applySnapshotToLocalDb,
  discardFailedOp,
  enqueueOfflineOperation,
  getPendingSyncCount,
  listFailedOps,
  retryFailedOp,
  runSyncCycle,
  type SnapshotResponse
} from "../src/offline/syncEngine";
import { readableForeground, resolveBgHex } from "../src/theme/appearance";
import type { CatalogEquipment, MovementItem } from "../src/types";
import {
  daysOverdue,
  isOverdue,
  isScheduleOverdue,
  movementFlowSummary,
  movementStatusLabel
} from "../src/types/labels";
import { buildCalendarEvents, filterCalendarEvents } from "../src/utils/calendar";
import {
  clampCrop,
  dataUrlExtension,
  estimateDataUrlBytes,
  fitAspectCrop,
  getOutputDimensions,
  resizeCropByCorner
} from "../src/utils/imageEditor";
import {
  collectSectorFilterOptions,
  isIsoInLocalDateRange,
  matchEquipmentSector,
  matchMovementSector
} from "../src/utils/sectorFilters";

function makeEquipment(overrides?: Partial<CatalogEquipment>): CatalogEquipment {
  const now = "2026-11-10T10:00:00.000Z";
  return {
    id: 1,
    client_uuid: "00000000-0000-4000-8000-000000000001",
    name: "Notebook Dell",
    patrimony: "PAT-10",
    category: "Notebook",
    ownership_type: "proprio_ti",
    condition_status: "disponivel",
    origin: "",
    received_from: "",
    reason: "",
    notes: "",
    active: 1,
    version: 1,
    created_by_id: 1,
    created_by_name: "Admin",
    updated_by_id: 1,
    updated_by_name: "Admin",
    created_at: now,
    updated_at: now,
    ...overrides
  };
}

function makeMovement(overrides?: Partial<MovementItem>): MovementItem {
  const now = "2026-11-10T10:00:00.000Z";
  return {
    id: 10,
    client_uuid: "00000000-0000-4000-8000-000000000010",
    document_code: "MOV-0010",
    movement_type: "saida",
    equipment_id: 1,
    equipment_name: "Notebook Dell",
    patrimony: "PAT-10",
    category: "Notebook",
    serial_number: "",
    origin_sector_id: null,
    origin_name: "Setor de TI",
    origin_location: "",
    destination_sector_id: 1,
    destination_name: "RH",
    destination_location: "Sala 1",
    department_sector_id: 1,
    department_name: "RH",
    sector_id: 1,
    sector_name: "RH",
    install_location: "Sala 1",
    contact_person: "Maria",
    received_by: "Maria",
    reason: "Empréstimo",
    notes: "",
    status: "em_uso",
    is_permanent: 0,
    version: 1,
    out_at: now,
    due_at: "2026-11-17T10:00:00.000Z",
    scheduled_at: null,
    returned_at: null,
    completed_at: null,
    return_person: "",
    return_destination: "",
    parent_movement_id: null,
    cancelled_at: null,
    cancel_reason: "",
    registered_by_id: 1,
    registered_by_name: "Admin",
    returned_to_id: null,
    returned_to_name: null,
    created_at: now,
    updated_at: now,
    ...overrides
  };
}

function makeSnapshot(overrides?: Partial<SnapshotResponse>): SnapshotResponse {
  return {
    server_time: "2026-11-10T12:00:00.000Z",
    settings: { app_name: "twCIN", org_name: "TI", logo_data_url: "", loan_default_days: 7 },
    movements: [],
    movement_events: [],
    catalog_equipments: [makeEquipment()],
    catalog_sectors: [],
    catalog_categories: [],
    catalog_locations: [],
    suggestions: { equipments: [], sectors: [], categories: [], locations: [], people: [], reasons: [] },
    users: [],
    ...overrides
  };
}

describe("twCIN Frontend — labels, calendário e motor offline", () => {
  beforeEach(async () => {
    await offlineDb.transaction(
      "rw",
      [
        offlineDb.movements,
        offlineDb.movementEvents,
        offlineDb.equipments,
        offlineDb.sectors,
        offlineDb.categories,
        offlineDb.locations,
        offlineDb.users,
        offlineDb.syncQueue,
        offlineDb.failedOps,
        offlineDb.meta
      ],
      async () => {
        await Promise.all([
          offlineDb.movements.clear(),
          offlineDb.movementEvents.clear(),
          offlineDb.equipments.clear(),
          offlineDb.sectors.clear(),
          offlineDb.categories.clear(),
          offlineDb.locations.clear(),
          offlineDb.users.clear(),
          offlineDb.syncQueue.clear(),
          offlineDb.failedOps.clear(),
          offlineDb.meta.clear()
        ]);
      }
    );
  });

  it("calcula atraso e rótulos de movimentação corretamente", () => {
    const past = "2026-11-01T12:00:00.000Z";
    const now = new Date("2026-11-04T12:00:00.000Z").getTime();

    assert.equal(isOverdue({ movement_type: "saida", status: "em_uso", is_permanent: 0, due_at: past }, now), true);
    assert.equal(daysOverdue({ status: "em_uso", due_at: past, scheduled_at: null, out_at: past }, now), 3);
    assert.equal(isOverdue({ movement_type: "saida", status: "devolvido", is_permanent: 0, due_at: past }, now), false);
    assert.equal(
      isScheduleOverdue({ status: "agendado", scheduled_at: past, out_at: past }, now),
      true
    );

    assert.equal(
      movementStatusLabel({ movement_type: "saida", status: "em_uso", is_permanent: 1, due_at: null, scheduled_at: null, out_at: past }, now),
      "Instalação fixa"
    );
    assert.equal(
      movementStatusLabel({ movement_type: "saida", status: "em_uso", is_permanent: 0, due_at: past, scheduled_at: null, out_at: past }, now),
      "Devolução atrasada"
    );
    assert.equal(
      movementFlowSummary({
        origin_name: "Recursos Didáticos",
        origin_location: "Sala 10",
        destination_name: "Setor de TI",
        destination_location: "",
        sector_name: "Recursos Didáticos"
      }),
      "Recursos Didáticos · Sala 10 → Setor de TI"
    );

    assert.equal(readableForeground("#002d6b"), "#ffffff");
    assert.equal(readableForeground("#f8fafc"), "#0f172a");
    const lightFromDark = resolveBgHex("#111827", false);
    assert.ok(lightFromDark);
    assert.equal(readableForeground(lightFromDark), "#0f172a");
    assert.equal(resolveBgHex("", false), null);
  });

  it("projeta eventos do calendário diferenciando agendados, realizados e devoluções", () => {
    const now = new Date("2026-11-15T12:00:00.000Z").getTime();
    const agendado = makeMovement({
      client_uuid: "a1",
      status: "agendado",
      scheduled_at: "2026-11-20T14:00:00.000Z",
      out_at: "2026-11-20T14:00:00.000Z"
    });
    const emprestimoAtrasado = makeMovement({
      client_uuid: "a2",
      status: "em_uso",
      out_at: "2026-11-10T10:00:00.000Z",
      due_at: "2026-11-12T10:00:00.000Z"
    });
    const entradaDevolvida = makeMovement({
      client_uuid: "a3",
      movement_type: "entrada",
      status: "devolvido",
      out_at: "2026-11-05T10:00:00.000Z",
      completed_at: "2026-11-08T16:00:00.000Z",
      returned_at: "2026-11-08T16:00:00.000Z",
      due_at: null
    });

    const events = buildCalendarEvents([agendado, emprestimoAtrasado, entradaDevolvida], now);
    assert.equal(events.filter((e) => e.kind === "agendado").length, 1);
    assert.equal(events.filter((e) => e.kind === "realizado").length, 2);
    assert.equal(events.filter((e) => e.kind === "devolucao_prevista" && e.isOverdue).length, 1);
    assert.equal(events.filter((e) => e.kind === "devolucao_realizada").length, 1);

    const onlyPlanned = filterCalendarEvents(events, { scope: "agendados", movementType: "all" });
    assert.equal(onlyPlanned.length, 1);
    assert.equal(onlyPlanned[0].isPlanned, true);
  });

  it("calcula recorte proporcional, redimensionamento e metadados de imagem", () => {
    const sq = fitAspectCrop(1600, 900, 1);
    assert.ok(Math.abs(sq.h - 1) < 1e-6);
    assert.ok(Math.abs(sq.w - 9 / 16) < 1e-6);

    const resized = resizeCropByCorner(sq, "se", -0.2, -0.2, 1600, 900, 1);
    assert.ok(resized.w < sq.w);

    const clamped = clampCrop({ x: 0.9, y: 0.9, w: 0.5, h: 0.5 });
    assert.equal(clamped.x, 0.5);
    assert.equal(clamped.y, 0.5);

    const dims = getOutputDimensions(2000, 1000, { x: 0, y: 0, w: 1, h: 1 }, 512);
    assert.equal(dims.width, 512);
    assert.equal(dims.height, 256);

    assert.equal(dataUrlExtension("data:image/webp;base64,AAAA"), "webp");
    assert.equal(dataUrlExtension("data:image/jpeg;base64,AAAA"), "jpg");
    assert.equal(estimateDataUrlBytes("data:image/webp;base64,UklGRg=="), 4);
  });

  it("atualiza situação otimista do equipamento offline e preserva fila pendente e eventos após snapshot", async () => {
    const eq = makeEquipment();
    await offlineDb.equipments.put(eq);
    await applyLocalEquipmentCondition(eq.id, "emprestado", true);

    const pendingMov = makeMovement({ id: -1, document_code: "PENDENTE" });
    await enqueueOfflineOperation({
      type: "movement.create",
      client_uuid: pendingMov.client_uuid,
      user_id: 1,
      payload: { equipment_id: eq.id },
      optimistic: { table: "movements", record: pendingMov }
    });

    await applySnapshotToLocalDb(
      makeSnapshot({
        catalog_equipments: [makeEquipment({ condition_status: "disponivel" })],
        movement_events: [
          {
            id: 99,
            movement_id: 10,
            event_type: "created",
            from_status: null,
            to_status: "em_uso",
            title: "Saída registrada",
            note: "",
            event_at: "2026-11-10T10:00:00.000Z",
            actor_id: 1,
            actor_name: "Admin",
            created_at: "2026-11-10T10:00:00.000Z"
          }
        ]
      })
    );

    const afterEq = await offlineDb.equipments.get(eq.client_uuid);
    const afterMov = await offlineDb.movements.get(pendingMov.client_uuid);
    assert.equal(afterEq?.condition_status, "emprestado");
    assert.equal(afterMov?.document_code, "PENDENTE");
    assert.equal(await offlineDb.movementEvents.count(), 1);
  });

  it("processa lote no runSyncCycle, move conflito/erro para failedOps e permite retry/descarte", async () => {
    await enqueueOfflineOperation({ type: "sector.create", user_id: 1, payload: { name: "TI" } });
    await enqueueOfflineOperation({
      type: "movement.update",
      entity_id: 10,
      user_id: 1,
      payload: { notes: "editado offline", expected_version: 1 }
    });

    const originalFetch = globalThis.fetch;
    try {
      let callCount = 0;
      globalThis.fetch = (async () => {
        callCount++;
        const queue = await offlineDb.syncQueue.orderBy("id").toArray();
        if (callCount === 1) {
          return new Response(
            JSON.stringify({
              results: [
                { op_id: queue[0].op_id, status: "applied" },
                { op_id: queue[1].op_id, status: "conflict", error: "Atualizado por outro usuário" }
              ],
              snapshot: makeSnapshot()
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            results: [{ op_id: queue[0].op_id, status: "applied" }],
            snapshot: makeSnapshot()
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;

      const res1 = await runSyncCycle(1);
      assert.deepEqual(res1, { synced: 1, failed: 1 });
      const failed = await listFailedOps(1);
      assert.equal(failed.length, 1);

      await retryFailedOp(failed[0].id!, true);
      const res2 = await runSyncCycle(1);
      assert.deepEqual(res2, { synced: 1, failed: 0 });

      const addedFailId = await offlineDb.failedOps.add({
        op_id: "fail-discard",
        type: "movement.return",
        entity_id: 10,
        payload: {},
        created_at: "2026-11-10T10:00:00.000Z",
        failed_at: "2026-11-10T10:01:00.000Z",
        status: "error",
        error: "Erro",
        user_id: 1
      });
      await discardFailedOp(addedFailId);
      assert.equal((await listFailedOps(1)).length, 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("preserva fila offline em erro de rede/401 e isola dados no logout entre usuários", async () => {
    await offlineDb.equipments.put(makeEquipment());
    await enqueueOfflineOperation({ type: "sector.create", user_id: 1, payload: { name: "A" } });
    await enqueueOfflineOperation({ type: "sector.create", user_id: 2, payload: { name: "B" } });

    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: "Não autenticado" }), { status: 401, headers: { "content-type": "application/json" } })) as typeof fetch;
      const authRes = await runSyncCycle(1);
      assert.equal(authRes.authExpired, true);

      globalThis.fetch = (async () => {
        throw new TypeError("Failed to fetch");
      }) as typeof fetch;
      const netRes = await runSyncCycle(1);
      assert.deepEqual(netRes, { synced: 0, failed: 0 });
    } finally {
      globalThis.fetch = originalFetch;
    }

    await clearLocalDataForLogout(1);
    assert.equal(await offlineDb.equipments.count(), 0);
    assert.equal(await getPendingSyncCount(1), 0);
    assert.equal(await getPendingSyncCount(2), 1);

    await clearAllLocalData();
    assert.equal(await getPendingSyncCount(2), 0);
  });

  it("filtra setores por ID ou nome legado e respeita intervalo de datas do dossiê", () => {
    const sectorOpt = { id: 7, name: "Recursos Didáticos" };
    assert.equal(
      matchEquipmentSector({ origin_sector_id: 7, origin: "Nome Antigo", received_from: "" }, sectorOpt),
      true
    );
    assert.equal(
      matchMovementSector(
        {
          sector_id: 7,
          sector_name: "Antigo",
          department_sector_id: 7,
          department_name: "Recursos Didáticos",
          origin_sector_id: 7,
          origin_name: "Recursos Didáticos",
          destination_sector_id: null,
          destination_name: "Setor de TI"
        },
        sectorOpt
      ),
      true
    );

    const eq = makeEquipment({ origin_sector_id: null, origin: "Laboratório 2" });
    const opts = collectSectorFilterOptions(
      [{ id: 7, name: "Recursos Didáticos", is_default: 0, active: 1, created_at: "", updated_at: "" }],
      [eq],
      []
    );
    assert.deepEqual(
      opts.map((o) => o.name),
      ["Laboratório 2", "Recursos Didáticos"]
    );

    assert.equal(isIsoInLocalDateRange("2026-11-10T15:00:00.000Z", "2026-11-10", "2026-11-10"), true);
    assert.equal(isIsoInLocalDateRange("2026-11-08T12:00:00.000Z", "2026-11-10", ""), false);
  });

  it("hidrata catálogo de categorias do snapshot e reaplica categoria criada offline ainda na fila", async () => {
    const now = "2026-11-11T10:00:00.000Z";
    await enqueueOfflineOperation({
      type: "category.create",
      user_id: 1,
      payload: { name: "Scanner", is_default: false },
      optimistic: {
        table: "categories",
        record: { id: -50, name: "Scanner", is_default: 0, active: 1, created_at: now, updated_at: now }
      }
    });

    await applySnapshotToLocalDb(
      makeSnapshot({
        catalog_categories: [
          { id: 1, name: "Notebook", is_default: 1, active: 1, created_at: now, updated_at: now }
        ]
      })
    );

    const cached = await offlineDb.categories.toArray();
    assert.deepEqual(
      cached.map((c) => c.name).sort(),
      ["Notebook", "Scanner"]
    );
  });
});
