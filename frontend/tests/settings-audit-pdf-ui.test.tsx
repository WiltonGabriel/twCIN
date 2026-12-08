import "./setupDom";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PdfModal } from "../src/components/pdf/PdfModal";
import { AuditPanel } from "../src/components/settings/AuditPanel";
import { ConfiguracoesPage } from "../src/pages/ConfiguracoesPage";
import { DEFAULT_TECNICO_PERMISSIONS } from "../src/types/permissions";
import { installFetchMock, makeAuthUser, makeMovement, makeMovementEvent, makeSettings, makeUser, TEST_NOW } from "./fixtures";

describe("UI Configurações, Auditoria e Relatórios PDF", () => {
  let restoreFetch: (() => void) | null = null;

  afterEach(() => {
    cleanup();
    restoreFetch?.();
    restoreFetch = null;
  });

  it("ConfiguracoesPage: exibe 6 abas para @admin, oculta abas restritas e atualiza aparência/Sobre", async () => {
    const user = userEvent.setup();
    const mock = installFetchMock((req) => {
      if (req.url === "/api/health") {
        return { status: 200, body: { ok: true, status: "ok", version: "2.0.0", uptime_s: 42 } };
      }
      if (req.url === "/api/backup/status") {
        return { status: 200, body: { status: { enabled: true, interval_hours: 24, retain_count: 14, total_files: 2, latest_file: "bkp.db", latest_at: TEST_NOW, latest_size_bytes: 4096 } } };
      }
      return { status: 200, body: {} };
    });
    restoreFetch = mock.restore;

    const accents: string[] = [];
    const densities: string[] = [];

    const { rerender } = render(
      <ConfiguracoesPage
        user={makeAuthUser()}
        settings={makeSettings()}
        preference="system"
        systemTheme="light"
        appearance={{
          accentPreset: "blue",
          setAccentPreset: (v) => accents.push(v),
          density: "default",
          setDensity: (v) => densities.push(v),
          sidebarCollapsed: false,
          setSidebarCollapsed: () => {},
          defaultPage: "painel",
          setDefaultPage: () => {}
        }}
        pwa={{ canInstall: false, isInstalled: false, isIos: false, triggerInstall: async () => "unavailable" }}
        equipments={[]}
        movements={[]}
        sectors={[]}
        categories={[]}
        locations={[]}
        online
        syncing={false}
        pendingCount={0}
        failedOps={[]}
        lastSyncedAt={TEST_NOW}
        onSyncNow={() => {}}
        onResetCache={async () => {}}
        onRetryFailed={async () => {}}
        onDiscardFailed={async () => {}}
        onChangeTheme={() => {}}
        onChangePassword={async () => makeAuthUser()}
        onSettingsUpdated={() => {}}
        onBackupRestored={async () => {}}
        onLogoutAll={async () => {}}
      />
    );

    for (const label of ["Conta", "Aparência", "Instituição", "Sincronização", "Backup", "Sobre"]) {
      assert.ok(screen.getByRole("button", { name: new RegExp(label, "i") }), `Esperava aba ${label}`);
    }

    await user.click(screen.getByRole("button", { name: /Aparência/i }));
    await user.click(screen.getByRole("button", { name: /^Verde$/i }));
    await user.click(screen.getByRole("button", { name: /Compacta/i }));
    assert.deepEqual(accents, ["green"]);
    assert.deepEqual(densities, ["compact"]);

    await user.click(screen.getByRole("button", { name: /Instituição/i }));
    await waitFor(() => assert.ok(screen.getByText(/Pré-visualização do cabeçalho/i)));

    await user.click(screen.getByRole("button", { name: /Sobre/i }));
    await waitFor(() => assert.ok(screen.getByText("v2.0.0")));
    await waitFor(() => assert.ok(screen.getByText(/SQLite ativo · v2\.0\.0/i)));

    // Usuário sem acesso a Instituição e Backup vê apenas 4 abas
    const restricted = makeAuthUser({
      username: "tecnico1",
      role: "tecnico",
      permissions: { ...DEFAULT_TECNICO_PERMISSIONS, instituicao: false, backup: false }
    });
    rerender(
      <ConfiguracoesPage
        user={restricted}
        settings={makeSettings()}
        preference="system"
        systemTheme="light"
        appearance={{
          accentPreset: "blue",
          setAccentPreset: () => {},
          density: "default",
          setDensity: () => {},
          sidebarCollapsed: false,
          setSidebarCollapsed: () => {},
          defaultPage: "painel",
          setDefaultPage: () => {}
        }}
        pwa={{ canInstall: false, isInstalled: false, isIos: false, triggerInstall: async () => "unavailable" }}
        equipments={[]}
        movements={[]}
        sectors={[]}
        categories={[]}
        locations={[]}
        online
        syncing={false}
        pendingCount={0}
        failedOps={[]}
        lastSyncedAt={TEST_NOW}
        onSyncNow={() => {}}
        onResetCache={async () => {}}
        onRetryFailed={async () => {}}
        onDiscardFailed={async () => {}}
        onChangeTheme={() => {}}
        onChangePassword={async () => restricted}
        onSettingsUpdated={() => {}}
        onBackupRestored={async () => {}}
        onLogoutAll={async () => {}}
      />
    );

    assert.equal(Boolean(screen.queryByRole("button", { name: /Instituição/i })), false, "Aba Instituição não deveria aparecer sem permissão");
    assert.equal(Boolean(screen.queryByRole("button", { name: /Backup/i })), false, "Aba Backup não deveria aparecer sem permissão");
  });

  it("AuditPanel: carrega registros, expande snapshot antes/depois e dispara Gerar PDF", async () => {
    const user = userEvent.setup();
    const mock = installFetchMock((req) => {
      if (req.url.startsWith("/api/audit")) {
        return {
          status: 200,
          body: {
            items: [
              {
                id: 1,
                user_id: 1,
                user_name: "Administrador",
                action: "DELETE",
                entity: "catalog_location",
                entity_id: 5,
                summary: "Local removido: Sala 104",
                before_json: JSON.stringify({ id: 5, name: "Sala 104" }),
                after_json: null,
                ip_address: "127.0.0.1",
                created_at: TEST_NOW
              }
            ],
            next_before_id: null
          }
        };
      }
      return { status: 200, body: {} };
    });
    restoreFetch = mock.restore;

    let printedCount = 0;
    render(
      <AuditPanel
        users={[makeUser()]}
        online
        onPrintReport={(items) => {
          printedCount = items.length;
        }}
      />
    );

    await waitFor(() => assert.ok(screen.getByText("Local removido: Sala 104")));
    await user.click(screen.getByRole("button", { name: /Detalhes/i }));
    assert.ok(screen.getByText("Antes"));

    await user.click(screen.getByRole("button", { name: /Gerar PDF/i }));
    assert.equal(printedCount, 1);
  });

  it("PdfModal: renderiza comprovante com endereço, termo customizado e linha do tempo", () => {
    const mov = makeMovement({ document_code: "MOV-0099", movement_type: "entrada", status: "em_manutencao", equipment_name: "Servidor DNS" });
    render(
      <PdfModal
        payload={{
          kind: "movement",
          item: mov,
          events: [makeMovementEvent({ title: "Movimentação registrada", note: "Fonte em análise" })]
        }}
        settings={makeSettings({ org_address: "Bloco A, Sala TI", entry_term_text: "Termo customizado de bancada." })}
        onClose={() => {}}
      />
    );

    const dialog = screen.getByRole("dialog", { name: /Visualização para Impressão \/ PDF/i });
    assert.ok(within(dialog).getByText("MOV-0099"));
    assert.ok(within(dialog).getByText(/Bloco A, Sala TI/));
    assert.ok(within(dialog).getByText(/Termo customizado de bancada\./));
    assert.ok(within(dialog).getByText("Fonte em análise"));
  });
});
