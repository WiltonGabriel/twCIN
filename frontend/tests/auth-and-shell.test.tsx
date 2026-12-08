import "./setupDom";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppShell } from "../src/components/layout/AppShell";
import { ForcePasswordChangePage } from "../src/pages/ForcePasswordChangePage";
import { LoginPage } from "../src/pages/LoginPage";
import { UsuariosPage } from "../src/pages/UsuariosPage";
import { ApiError } from "../src/services/api";
import { DEFAULT_TECNICO_PERMISSIONS } from "../src/types/permissions";
import { installFetchMock, makeAuthUser, makeSettings, makeUser } from "./fixtures";

describe("UI Autenticação, Shell e Equipe", () => {
  let restoreFetch: (() => void) | null = null;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    restoreFetch?.();
    restoreFetch = null;
  });

  it("LoginPage: fixa usuário admin no setup inicial, alterna para restore e exibe erro no login", async () => {
    const user = userEvent.setup();
    let setupCalls = 0;

    const { rerender } = render(
      <LoginPage
        needsSetup
        settings={makeSettings()}
        onLogin={async () => {}}
        onSetupInitial={async () => {
          setupCalls += 1;
        }}
        onRestoreInitial={async () => ({ restored_users: 0, restored_equipments: 0, restored_movements: 0 })}
      />
    );

    const userInput = screen.getByLabelText(/Usuário principal/i) as HTMLInputElement;
    assert.equal(userInput.value, "admin");
    assert.equal(userInput.readOnly, true);

    await user.type(screen.getByLabelText(/^Senha \(mín\. 8 caracteres\)/i), "123");
    await user.type(screen.getByLabelText(/Confirmar senha/i), "123");
    await user.click(screen.getByRole("button", { name: /Criar primeiro usuário/i }));

    await waitFor(() => {
      assert.ok(screen.getByRole("alert").textContent?.includes("mínimo 8 caracteres"));
    });
    assert.equal(setupCalls, 0);

    await user.click(screen.getByRole("button", { name: /Já tem um backup\?/i }));
    assert.ok(screen.getByRole("button", { name: /Importar backup e restaurar/i }));

    rerender(
      <LoginPage
        needsSetup={false}
        settings={makeSettings()}
        onLogin={async () => {
          throw new ApiError("Usuário ou senha inválidos.", 401);
        }}
        onSetupInitial={async () => {}}
        onRestoreInitial={async () => ({ restored_users: 0, restored_equipments: 0, restored_movements: 0 })}
      />
    );

    await user.type(screen.getByLabelText(/Usuário/i), "tecnico1");
    await user.type(screen.getByLabelText(/Senha/i), "errada");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => {
      assert.ok(screen.getByRole("alert").textContent?.includes("Usuário ou senha inválidos."));
    });
  });

  it("ForcePasswordChangePage: valida divergência e envia troca obrigatória de senha", async () => {
    const user = userEvent.setup();
    let submitted: { current: string; next: string } | null = null;

    render(
      <ForcePasswordChangePage
        user={makeAuthUser({ username: "op1", full_name: "Operador Um", must_change_password: true })}
        settings={makeSettings()}
        onChangePassword={async (c, n) => {
          submitted = { current: c, next: n };
          return makeAuthUser({ username: "op1", full_name: "Operador Um", must_change_password: false });
        }}
        onLogout={() => {}}
      />
    );

    await user.type(screen.getByLabelText(/Senha atual/i), "Temp12345");
    await user.type(screen.getByLabelText(/^Nova senha/i), "NovaSenha123");
    await user.type(screen.getByLabelText(/Confirmar nova senha/i), "Diferente123");
    await user.click(screen.getByRole("button", { name: /Salvar nova senha/i }));

    await waitFor(() => {
      assert.ok(screen.getByRole("alert").textContent?.includes("não confere"));
    });
    assert.equal(submitted, null);

    await user.clear(screen.getByLabelText(/Confirmar nova senha/i));
    await user.type(screen.getByLabelText(/Confirmar nova senha/i), "NovaSenha123");
    await user.click(screen.getByRole("button", { name: /Salvar nova senha/i }));

    await waitFor(() => assert.deepEqual(submitted, { current: "Temp12345", next: "NovaSenha123" }));
  });

  it("AppShell: filtra menus pelas permissões Acesso: e recolhe/expande a barra lateral", async () => {
    const user = userEvent.setup();
    let collapsedState = false;
    const navigated: string[] = [];

    const restrictedUser = makeAuthUser({
      username: "balcao",
      full_name: "Operador Balcão",
      role: "tecnico",
      permissions: {
        ...DEFAULT_TECNICO_PERMISSIONS,
        calendario: false,
        inventario: false,
        cadastros: false,
        equipe: false,
        auditoria: false
      }
    });

    const { rerender } = render(
      <AppShell
        user={restrictedUser}
        settings={makeSettings()}
        activePage="painel"
        onNavigate={(p) => navigated.push(p)}
        onNewMovement={() => {}}
        onOpenAccount={() => {}}
        onLogout={() => {}}
        themePreference="system"
        onChangeTheme={() => {}}
        sidebarCollapsed={collapsedState}
        onToggleSidebar={() => {
          collapsedState = !collapsedState;
        }}
        online
        syncing={false}
        pendingCount={0}
        failedCount={0}
        justSynced={false}
        syncNotice={null}
        onClearSyncNotice={() => {}}
        onSyncNow={() => {}}
        onOpenSync={() => {}}
      >
        <div>Conteúdo de teste</div>
      </AppShell>
    );

    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    assert.ok(within(nav).queryByRole("button", { name: /Painel/i }));
    assert.ok(within(nav).queryByRole("button", { name: /Movimentações/i }));
    assert.ok(within(nav).queryByRole("button", { name: /Configurações/i }));
    assert.equal(Boolean(within(nav).queryByRole("button", { name: /Calendário/i })), false);
    assert.equal(Boolean(within(nav).queryByRole("button", { name: /Equipe/i })), false);
    assert.equal(Boolean(within(nav).queryByRole("button", { name: /Auditoria/i })), false);

    await user.click(screen.getByRole("button", { name: "Recolher barra lateral" }));
    assert.equal(collapsedState, true);

    rerender(
      <AppShell
        user={restrictedUser}
        settings={makeSettings()}
        activePage="painel"
        onNavigate={(p) => navigated.push(p)}
        onNewMovement={() => {}}
        onOpenAccount={() => {}}
        onLogout={() => {}}
        themePreference="system"
        onChangeTheme={() => {}}
        sidebarCollapsed
        onToggleSidebar={() => {}}
        online
        syncing={false}
        pendingCount={0}
        failedCount={0}
        justSynced={false}
        syncNotice={null}
        onClearSyncNotice={() => {}}
        onSyncNow={() => {}}
        onOpenSync={() => {}}
      >
        <div>Conteúdo de teste</div>
      </AppShell>
    );

    assert.ok(screen.getByRole("button", { name: "Expandir barra lateral" }));
    await user.click(within(nav).getByRole("button", { name: "Movimentações" }));
    assert.deepEqual(navigated, ["movimentacoes"]);
  });

  it("UsuariosPage (Equipe): protege @admin, aplica presets de Acesso: e cria/exclui integrante via ConfirmDialog", async () => {
    const user = userEvent.setup();
    const mock = installFetchMock((req) => {
      if (req.method === "POST" && req.url === "/api/users") {
        return { status: 201, body: { item: makeUser({ id: 2, full_name: "Auxiliar TI", username: "auxiliar" }) } };
      }
      if (req.method === "DELETE" && req.url === "/api/users/2") {
        return { status: 200, body: { deleted: true, id: 2 } };
      }
      return { status: 200, body: {} };
    });
    restoreFetch = mock.restore;

    let refreshCount = 0;
    const secondary = makeUser({
      id: 2,
      full_name: "Auxiliar TI",
      username: "auxiliar",
      role: "tecnico",
      permissions: { ...DEFAULT_TECNICO_PERMISSIONS }
    });

    render(
      <UsuariosPage
        users={[makeUser(), secondary]}
        currentUser={makeAuthUser()}
        online
        onRefresh={async () => {
          refreshCount += 1;
        }}
      />
    );

    assert.ok(screen.getByText("Conta principal"));
    assert.equal(Boolean(screen.queryByRole("button", { name: /Excluir Administrador/i })), false);

    await user.type(screen.getByLabelText(/Nome completo/i), "Novo Técnico");
    await user.type(screen.getByLabelText(/Usuário \(login\)/i), "novotec");
    await user.type(screen.getByLabelText(/Senha inicial/i), "SenhaForte99");
    await user.click(screen.getByRole("button", { name: "Acesso total" }));
    await user.click(screen.getByRole("button", { name: "Cadastrar integrante" }));

    await waitFor(() => assert.equal(mock.calls.filter((c) => c.method === "POST").length, 1));
    assert.equal((mock.calls[0].body as { permissions: Record<string, boolean> }).permissions.auditoria, true);

    await user.click(screen.getByRole("button", { name: "Excluir Auxiliar TI" }));
    const dialog = screen.getByRole("dialog", { name: /Excluir integrante "@auxiliar"/i });
    await user.click(within(dialog).getByRole("button", { name: "Excluir integrante" }));

    await waitFor(() => assert.ok(mock.calls.some((c) => c.method === "DELETE" && c.url === "/api/users/2")));
    assert.ok(refreshCount >= 2);
  });
});
