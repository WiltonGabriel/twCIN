import "./setupDom";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MovementDetailDrawer } from "../src/components/movements/MovementDetailDrawer";
import { MovementFormModal } from "../src/components/movements/MovementFormModal";
import { CalendarioPage } from "../src/pages/CalendarioPage";
import { MovimentacoesPage } from "../src/pages/MovimentacoesPage";
import { PainelPage } from "../src/pages/PainelPage";
import { installFetchMock, makeEquipment, makeMovement, makeMovementEvent, makeSector, makeSuggestions } from "./fixtures";

describe("UI Operacional — Painel, Movimentações, Gaveta e Calendário", () => {
  let restoreFetch: (() => void) | null = null;

  afterEach(() => {
    cleanup();
    restoreFetch?.();
    restoreFetch = null;
  });

  it("PainelPage: exibe alertas por dueAlertDays, filtra na busca global e aciona devolução rápida", async () => {
    const user = userEvent.setup();
    const pastDue = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const returned: string[] = [];

    const overdueLoan = makeMovement({
      id: 1,
      client_uuid: "m-1",
      document_code: "MOV-0001",
      equipment_name: "Notebook Atrasado",
      movement_type: "saida",
      status: "em_uso",
      due_at: pastDue
    });
    const entryOpen = makeMovement({
      id: 2,
      client_uuid: "m-2",
      document_code: "MOV-0002",
      equipment_name: "Desktop Secretaria",
      movement_type: "entrada",
      status: "em_analise",
      due_at: null
    });

    render(
      <PainelPage
        equipments={[]}
        movements={[overdueLoan, entryOpen]}
        dueAlertDays={2}
        onNavigate={() => {}}
        onNewMovement={() => {}}
        onSelectMovement={() => {}}
        onQuickConfirm={async () => {}}
        onQuickReturn={async (m) => {
          returned.push(m.client_uuid);
        }}
      />
    );

    assert.ok(screen.getAllByText(/Desktop Secretaria/i).length >= 1);
    assert.ok(screen.getAllByText(/Notebook Atrasado/i).length >= 1);

    const searchInput = screen.getByRole("searchbox");
    await user.type(searchInput, "Desktop");
    await waitFor(() => assert.ok(screen.getAllByText(/Desktop Secretaria/i).length >= 1));

    await user.clear(searchInput);
    const returnButtons = screen.getAllByRole("button", { name: /Devolver/i });
    await user.click(returnButtons[0]);
    await waitFor(() => assert.deepEqual(returned, ["m-1"]));
  });

  it("MovementFormModal: bloqueia equipamento já fora na saída e envia criação em entrada", async () => {
    const user = userEvent.setup();
    const blockedEq = makeEquipment({ id: 2, client_uuid: "eq-2", name: "Projetor Epson", condition_status: "emprestado" });
    const createdPayloads: unknown[] = [];

    render(
      <MovementFormModal
        open
        initial={{ mode: "create", initialType: "saida" }}
        equipments={[blockedEq]}
        movements={[makeMovement({ equipment_id: 2, status: "em_uso" })]}
        sectors={[makeSector()]}
        locations={[]}
        suggestions={makeSuggestions()}
        loanDefaultDays={7}
        onCreateSector={async (p) => makeSector({ id: 9, name: p.name })}
        onCreate={async (payload) => {
          createdPayloads.push(payload);
          return undefined;
        }}
        onUpdate={async () => {}}
        onClose={() => {}}
      />
    );

    const dialog = screen.getByRole("dialog", { name: "Nova movimentação" });
    const itemInput = within(dialog).getByPlaceholderText(/Computador Sala 12/i);
    await user.click(itemInput);

    const blockedBtn = within(dialog).getByRole("button", { name: /Projetor Epson/i }) as HTMLButtonElement;
    assert.equal(blockedBtn.disabled, true);

    await user.click(within(dialog).getByRole("button", { name: "Entrada no TI" }));
    await user.type(itemInput, "Monitor Reserva");
    await user.click(within(dialog).getByRole("button", { name: "Manutenção / verificação" }));

    fireEvent.submit(within(dialog).getByRole("button", { name: /Registrar/i }).closest("form")!);
    await waitFor(() => assert.equal(createdPayloads.length, 1));
  });

  it("MovimentacoesPage: filtra abas/tipos, abre edição e exclui movimentação com ConfirmDialog", async () => {
    const user = userEvent.setup();
    const edited: string[] = [];
    const deleted: string[] = [];

    const openOut = makeMovement({ client_uuid: "m-out", document_code: "MOV-0011", movement_type: "saida", equipment_name: "Notebook X", status: "em_uso" });
    const finishedIn = makeMovement({ id: 12, client_uuid: "m-in", document_code: "MOV-0012", movement_type: "entrada", equipment_name: "Cabo HDMI", status: "devolvido" });

    render(
      <MovimentacoesPage
        items={[openOut, finishedIn]}
        equipments={[]}
        sectors={[makeSector()]}
        online
        onNewMovement={() => {}}
        onSelectMovement={() => {}}
        onEditMovement={(m) => edited.push(m.document_code)}
        onDeleteMovement={async (m) => {
          deleted.push(m.document_code);
        }}
        onQuickConfirm={async () => {}}
        onQuickReturn={async () => {}}
        onPrintSingle={() => {}}
        onPrintList={() => {}}
      />
    );

    assert.ok(screen.getByText("Notebook X"));
    assert.equal(Boolean(screen.queryByText("Cabo HDMI")), false);

    await user.click(screen.getByRole("tab", { name: /Histórico completo/i }));
    assert.ok(screen.getByText("Cabo HDMI"));

    await user.click(screen.getByRole("button", { name: "Editar MOV-0012" }));
    assert.deepEqual(edited, ["MOV-0012"]);

    await user.click(screen.getByRole("button", { name: "Excluir MOV-0012" }));
    const confirmDlg = screen.getByRole("dialog", { name: /Excluir MOV-0012/i });
    await user.click(within(confirmDlg).getByRole("button", { name: "Excluir movimentação" }));

    await waitFor(() => assert.deepEqual(deleted, ["MOV-0012"]));
  });

  it("MovementDetailDrawer: evolui etapa, adiciona nota rápida e confirma exclusão", async () => {
    const user = userEvent.setup();
    const mock = installFetchMock(() => ({
      status: 200,
      body: { item: makeMovement({ id: 20, movement_type: "entrada", status: "recebido" }), events: [makeMovementEvent({ movement_id: 20 })], related_movements: [] }
    }));
    restoreFetch = mock.restore;

    const addedEvents: Array<{ status?: string; note?: string }> = [];
    const deletedIds: number[] = [];

    const entryMov = makeMovement({
      id: 20,
      document_code: "MOV-0020",
      movement_type: "entrada",
      status: "recebido",
      equipment_name: "PC Coordenação"
    });

    render(
      <MovementDetailDrawer
        movement={entryMov}
        allMovements={[entryMov]}
        localEvents={[makeMovementEvent({ movement_id: 20 })]}
        suggestions={makeSuggestions()}
        online
        onSelectMovement={() => {}}
        onEdit={() => {}}
        onForward={() => {}}
        onUpdate={async () => {}}
        onConfirm={async () => {}}
        onComplete={async () => ({})}
        onAddEvent={async (_m, input) => {
          addedEvents.push(input);
        }}
        onPrint={() => {}}
        onOpenAudit={() => {}}
        onDelete={async (m) => {
          deletedIds.push(m.id);
        }}
        onClose={() => {}}
      />
    );

    const drawer = screen.getByRole("dialog", { name: /PC Coordenação/i });
    await user.click(within(drawer).getByRole("button", { name: "Em manutenção" }));
    await waitFor(() => assert.equal(addedEvents[0]?.status, "em_manutencao"));

    await user.type(within(drawer).getByLabelText(/Registrar andamento/i), "Trocada memória RAM");
    await user.click(within(drawer).getByRole("button", { name: "Adicionar" }));
    await waitFor(() => assert.equal(addedEvents[1]?.note, "Trocada memória RAM"));

    await user.click(within(drawer).getByRole("button", { name: "Excluir" }));
    const confirmDlg = screen.getByRole("dialog", { name: /Excluir MOV-0020/i });
    await user.click(within(confirmDlg).getByRole("button", { name: "Excluir movimentação" }));
    await waitFor(() => assert.deepEqual(deletedIds, [20]));
  });

  it("CalendarioPage: alterna Mensal/Semana e aciona geração de Agenda PDF", async () => {
    const user = userEvent.setup();
    let printedPeriod = "";

    render(
      <CalendarioPage
        movements={[makeMovement({ out_at: new Date().toISOString(), scheduled_at: new Date().toISOString(), status: "agendado" })]}
        onSelectMovement={() => {}}
        onScheduleForDate={() => {}}
        onPrintAgenda={({ periodLabel }) => {
          printedPeriod = periodLabel;
        }}
      />
    );

    await user.click(screen.getByRole("tab", { name: /Semana/i }));
    await user.click(screen.getByRole("button", { name: /Gerar PDF/i }));
    assert.ok(printedPeriod.startsWith("Semana de "));
  });
});
