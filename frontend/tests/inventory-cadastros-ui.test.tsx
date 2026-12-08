import "./setupDom";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { useState } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialog } from "../src/components/common/ConfirmDialog";
import { CategorySelector } from "../src/components/common/SectorSelector";
import { CadastrosPanel } from "../src/components/settings/CadastrosPanel";
import { AcervoSetoresPage } from "../src/pages/AcervoSetoresPage";
import { installFetchMock, makeCategory, makeEquipment, makeLocation, makeMovement, makeSector, makeSuggestions } from "./fixtures";

describe("UI Inventário, Cadastros e Confirmação Segura", () => {
  let restoreFetch: (() => void) | null = null;

  afterEach(() => {
    cleanup();
    restoreFetch?.();
    restoreFetch = null;
  });

  it("ConfirmDialog: exibe título/descrição/erro e dispara confirmar ou cancelar", async () => {
    const user = userEvent.setup();
    let confirmed = 0;
    let cancelled = 0;

    render(
      <ConfirmDialog
        open
        title="Excluir item teste?"
        description="Esta ação remove o registro."
        confirmLabel="Excluir agora"
        error="Falha simulada"
        onConfirm={() => {
          confirmed += 1;
        }}
        onCancel={() => {
          cancelled += 1;
        }}
      />
    );

    const dialog = screen.getByRole("dialog", { name: "Excluir item teste?" });
    assert.ok(within(dialog).getByRole("alert").textContent?.includes("Falha simulada"));

    await user.click(within(dialog).getByRole("button", { name: "Excluir agora" }));
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    assert.equal(confirmed, 1);
    assert.equal(cancelled, 1);
  });

  it("CategorySelector: busca, cria categoria em modal e exibe erro retornado pelo servidor", async () => {
    const user = userEvent.setup();

    function Harness({ shouldFail = false }: { shouldFail?: boolean }) {
      const [categories, setCategories] = useState([makeCategory({ id: 1, name: "Monitor" })]);
      const [value, setValue] = useState("");
      return (
        <CategorySelector
          id="cat-test"
          value={value}
          categories={categories}
          suggestedNames={["Monitor"]}
          onChange={setValue}
          onCreateCategory={async (payload) => {
            if (shouldFail) throw new Error("Já existe essa categoria.");
            const next = makeCategory({ id: 9, name: payload.name });
            setCategories((prev) => [...prev, next]);
            return next;
          }}
        />
      );
    }

    const { rerender } = render(<Harness />);
    await user.click(screen.getByRole("button", { name: /Selecionar categoria\.\.\./i }));
    await user.click(screen.getByRole("option", { name: /Digitar manualmente/i }));
    await user.type(screen.getByPlaceholderText("Digite o nome da categoria"), "Projetor");
    await user.click(screen.getByRole("button", { name: /Criar categoria/i }));

    const dialog = screen.getByRole("dialog", { name: "Confirmar criação de categoria" });
    await user.click(within(dialog).getByRole("button", { name: "Sim, criar categoria" }));

    await waitFor(() => assert.ok(screen.getByRole("button", { name: /Projetor/i })));

    rerender(<Harness shouldFail />);
    await user.click(screen.getByRole("button", { name: /Projetor/i }));
    await user.click(screen.getByRole("option", { name: /Digitar manualmente/i }));
    const manualInput = screen.getByPlaceholderText("Digite o nome da categoria");
    await user.clear(manualInput);
    await user.type(manualInput, "Duplicada");
    await user.click(screen.getByRole("button", { name: /Criar categoria/i }));
    const errDialog = screen.getByRole("dialog", { name: "Confirmar criação de categoria" });
    await user.click(within(errDialog).getByRole("button", { name: "Sim, criar categoria" }));

    await waitFor(() => {
      assert.ok(within(errDialog).getByRole("alert").textContent?.includes("Já existe essa categoria."));
    });
  });

  it("AcervoSetoresPage (Inventário): alterna para Catálogo, cria equipamento e bloqueia/permite exclusão", async () => {
    const user = userEvent.setup();
    const createdNames: string[] = [];
    const deletedIds: number[] = [];

    const eqFree = makeEquipment({ id: 1, client_uuid: "eq-1", name: "Dell U2422H", patrimony: "PAT-01" });
    const eqOut = makeEquipment({ id: 2, client_uuid: "eq-2", name: "Projetor Em Uso", patrimony: "PAT-02", condition_status: "emprestado" });

    render(
      <AcervoSetoresPage
        sectors={[makeSector()]}
        categories={[makeCategory()]}
        equipments={[eqFree, eqOut]}
        movements={[makeMovement({ equipment_id: 2, status: "em_uso" })]}
        suggestions={makeSuggestions()}
        online
        onSelectMovement={() => {}}
        onMoveEquipment={() => {}}
        onCreateEquipment={async (payload) => {
          createdNames.push(payload.name);
        }}
        onUpdateEquipment={async () => {}}
        onDeleteEquipment={async (eq) => {
          deletedIds.push(eq.id);
        }}
        onCreateSector={async (p) => makeSector({ id: 9, name: p.name })}
        onCreateCategory={async (p) => makeCategory({ id: 9, name: p.name })}
        onOpenEquipmentAudit={() => {}}
        onPrintMovement={() => {}}
        onPrintEquipmentsReport={() => {}}
        onPrintDossier={() => {}}
      />
    );

    await user.click(screen.getByRole("tab", { name: /Catálogo opcional/i }));
    assert.equal((screen.getByRole("button", { name: "Excluir Projetor Em Uso" }) as HTMLButtonElement).disabled, true);

    await user.click(screen.getByRole("button", { name: /Novo equipamento/i }));
    const modal = screen.getByRole("dialog", { name: /Novo equipamento/i });
    await user.type(within(modal).getAllByRole("textbox")[0], "Switch Cisco");
    await user.click(within(modal).getByRole("button", { name: "Cadastrar" }));
    await waitFor(() => assert.deepEqual(createdNames, ["Switch Cisco"]));

    await user.click(screen.getByRole("button", { name: "Excluir Dell U2422H" }));
    const confirmDlg = screen.getByRole("dialog", { name: /Excluir equipamento "Dell U2422H"/i });
    await user.click(within(confirmDlg).getByRole("button", { name: "Excluir definitivamente" }));
    await waitFor(() => assert.deepEqual(deletedIds, [1]));
  });

  it("CadastrosPanel: cria, edita e exclui setores, categorias e locais via API", async () => {
    const user = userEvent.setup();
    const mock = installFetchMock((req) => {
      if (req.method === "POST" && req.url === "/api/catalogs/locations") {
        return { status: 201, body: { item: makeLocation({ id: 5, name: "Auditório" }) } };
      }
      if (req.method === "DELETE") {
        return { status: 200, body: { deleted: true, id: 1 } };
      }
      return { status: 200, body: {} };
    });
    restoreFetch = mock.restore;

    const createdSectors: string[] = [];
    let refreshed = 0;

    render(
      <CadastrosPanel
        sectors={[makeSector()]}
        categories={[makeCategory()]}
        locations={[makeLocation()]}
        suggestions={makeSuggestions()}
        online
        onCreateSector={async (p) => {
          createdSectors.push(p.name);
          return makeSector({ id: 2, name: p.name });
        }}
        onCreateCategory={async (p) => makeCategory({ id: 2, name: p.name })}
        onRefresh={async () => {
          refreshed += 1;
        }}
      />
    );

    await user.type(screen.getByLabelText("Nome do setor"), "Coordenação");
    await user.click(screen.getByLabelText("Nome do setor").closest("form")!.querySelector("button[type='submit']")!);
    await waitFor(() => assert.deepEqual(createdSectors, ["Coordenação"]));

    await user.type(screen.getByLabelText("Nome do local"), "Sala 202");
    await user.click(screen.getByLabelText("Nome do local").closest("form")!.querySelector("button[type='submit']")!);
    await waitFor(() => assert.ok(mock.calls.some((c) => c.method === "POST" && c.url === "/api/catalogs/locations")));

    await user.click(screen.getByRole("button", { name: "Excluir Sala 104" }));
    const confirmDlg = screen.getByRole("dialog", { name: /Excluir local "Sala 104"/i });
    await user.click(within(confirmDlg).getByRole("button", { name: "Excluir definitivamente" }));
    await waitFor(() => assert.ok(mock.calls.some((c) => c.method === "DELETE" && c.url === "/api/catalogs/locations/1")));
    assert.ok(refreshed >= 2);
  });
});
