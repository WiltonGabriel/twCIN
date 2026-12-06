import "./setupDom";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CategorySelector } from "../src/components/common/SectorSelector";
import { MovementFormModal } from "../src/components/movements/MovementFormModal";
import { AcervoSetoresPage } from "../src/pages/AcervoSetoresPage";
import { LoginPage } from "../src/pages/LoginPage";
import { MovimentacoesPage } from "../src/pages/MovimentacoesPage";
import { ApiError } from "../src/services/api";
import type {
  CatalogCategory,
  CatalogEquipment,
  CatalogLocation,
  CatalogSector,
  MovementItem,
  PublicSettings,
  SuggestionsPayload
} from "../src/types";

const NOW = "2026-11-10T10:00:00.000Z";

function makeEquipment(overrides?: Partial<CatalogEquipment>): CatalogEquipment {
  return {
    id: 1,
    client_uuid: "eq-uuid-1",
    name: "Notebook Dell 5430",
    patrimony: "PAT-100",
    category_id: 1,
    category: "Notebook",
    ownership_type: "proprio_ti",
    condition_status: "disponivel",
    origin_sector_id: null,
    origin: "",
    received_from: "",
    received_at: NOW,
    reason: "",
    notes: "",
    active: 1,
    version: 1,
    created_by_id: 1,
    created_by_name: "Admin",
    updated_by_id: 1,
    updated_by_name: "Admin",
    created_at: NOW,
    updated_at: NOW,
    ...overrides
  };
}

function makeSector(overrides?: Partial<CatalogSector>): CatalogSector {
  return {
    id: 1,
    name: "Secretaria Acadêmica",
    is_default: 0,
    active: 1,
    created_at: NOW,
    updated_at: NOW,
    ...overrides
  };
}

function makeCategory(overrides?: Partial<CatalogCategory>): CatalogCategory {
  return {
    id: 1,
    name: "Notebook",
    is_default: 0,
    active: 1,
    created_at: NOW,
    updated_at: NOW,
    ...overrides
  };
}

function makeLocation(overrides?: Partial<CatalogLocation>): CatalogLocation {
  return {
    id: 1,
    name: "Sala 104",
    sector_id: 1,
    active: 1,
    created_at: NOW,
    ...overrides
  };
}

function makeMovement(overrides?: Partial<MovementItem>): MovementItem {
  return {
    id: 10,
    client_uuid: "mov-uuid-10",
    document_code: "MOV-0010",
    movement_type: "saida",
    equipment_id: 2,
    equipment_name: "Projetor Epson",
    patrimony: "PAT-200",
    category: "Projetor",
    serial_number: "",
    origin_sector_id: null,
    origin_name: "Setor de TI",
    origin_location: "",
    destination_sector_id: 1,
    destination_name: "Secretaria Acadêmica",
    destination_location: "Auditório",
    department_sector_id: 1,
    department_name: "Secretaria Acadêmica",
    sector_id: 1,
    sector_name: "Secretaria Acadêmica",
    install_location: "Auditório",
    contact_person: "Maria",
    received_by: "Maria",
    reason: "Empréstimo para evento ou aula",
    notes: "",
    status: "em_uso",
    is_permanent: 0,
    version: 1,
    out_at: NOW,
    due_at: "2020-01-01T23:59:59.000Z",
    scheduled_at: null,
    returned_at: null,
    completed_at: null,
    registered_by_id: 1,
    registered_by_name: "Técnico",
    returned_to_id: null,
    returned_to_name: null,
    created_at: NOW,
    updated_at: NOW,
    ...overrides
  };
}

const emptySuggestions: SuggestionsPayload = {
  equipments: [],
  sectors: [],
  categories: [],
  locations: ["Balcão Central"],
  people: ["João"],
  reasons: ["Problema em sala de aula", "Empréstimo para evento ou aula"]
};

const publicSettings: PublicSettings = {
  app_name: "twCIN",
  org_name: "CIN TI",
  org_subtitle: "",
  org_document: "",
  org_contact: "",
  loan_term_footer: "",
  logo_data_url: ""
};

describe("twCIN Frontend — testes de componentes e interação", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("MovementFormModal: bloqueia item indisponível na saída e envia payload completo", async () => {
    const created: unknown[] = [];
    const eqOk = makeEquipment({ id: 1, client_uuid: "eq-1", name: "Latitude 5430", patrimony: "PAT-01" });
    const eqMaint = makeEquipment({
      id: 2,
      client_uuid: "eq-2",
      name: "Switch Defeito",
      patrimony: "PAT-02",
      condition_status: "manutencao"
    });
    const sector = makeSector({ id: 5, name: "Coordenação" });

    render(
      <MovementFormModal
        open
        initial={{ mode: "create", initialType: "saida" }}
        equipments={[eqOk, eqMaint]}
        movements={[]}
        sectors={[sector]}
        locations={[makeLocation({ id: 1, name: "Sala 201", sector_id: 5 })]}
        suggestions={emptySuggestions}
        loanDefaultDays={7}
        onCreateSector={async (p) => makeSector({ id: 9, name: p.name })}
        onCreate={async (payload) => {
          created.push(payload);
          return undefined;
        }}
        onUpdate={async () => {}}
        onClose={() => {}}
      />
    );

    const dialog = screen.getByRole("dialog", { name: /Nova movimentação/i });
    const equipInput = within(dialog).getByLabelText(/Item \/ equipamento/i);
    fireEvent.focus(equipInput);

    const maintOption = within(dialog).getByRole("option", { name: /Switch Defeito/i });
    assert.equal(maintOption.getAttribute("aria-disabled"), "true");

    const okOption = within(dialog).getByRole("option", { name: /Latitude 5430/i });
    fireEvent.click(within(okOption).getByRole("button"));

    const sectorTrigger = within(dialog).getByRole("button", { name: /Departamento \/ destino/i });
    fireEvent.click(sectorTrigger);
    fireEvent.click(within(dialog).getByRole("option", { name: "Coordenação" }));

    fireEvent.change(within(dialog).getByLabelText(/Local \/ sala de destino/i), { target: { value: "Sala 201" } });
    fireEvent.change(within(dialog).getByLabelText(/Motivo/i), {
      target: { value: "Empréstimo para aula" }
    });

    fireEvent.submit(within(dialog).getByRole("button", { name: /Registrar movimentação/i }).closest("form")!);

    await waitFor(() => assert.equal(created.length, 1));
    const sent = created[0] as Record<string, unknown>;
    assert.equal(sent.equipment_id, 1);
    assert.equal(sent.equipment_name, "Latitude 5430");
    assert.equal(sent.destination_name, "Coordenação");
    assert.equal(sent.destination_location, "Sala 201");
    assert.equal(sent.reason, "Empréstimo para aula");
  });

  it("MovimentacoesPage: filtra abas e tipos e dispara ação de devolução rápida", async () => {
    const returned: string[] = [];
    const overdueMov = makeMovement({
      id: 10,
      client_uuid: "mov-overdue",
      document_code: "MOV-0010",
      equipment_name: "Projetor Atrasado",
      sector_name: "Auditório",
      destination_name: "Auditório"
    });
    const scheduledMov = makeMovement({
      id: 11,
      client_uuid: "mov-sched",
      document_code: "MOV-0011",
      movement_type: "entrada",
      equipment_name: "Notebook Agendado",
      status: "agendado",
      scheduled_at: "2099-01-01T14:00:00.000Z"
    });

    render(
      <MovimentacoesPage
        items={[overdueMov, scheduledMov]}
        equipments={[]}
        sectors={[makeSector({ id: 1, name: "Auditório" })]}
        onNewMovement={() => {}}
        onSelectMovement={() => {}}
        onQuickConfirm={async () => {}}
        onQuickReturn={async (item) => {
          returned.push(item.document_code);
        }}
        onPrintSingle={() => {}}
        onPrintList={() => {}}
      />
    );

    assert.ok(screen.getByText("Projetor Atrasado"));
    assert.equal(screen.queryByText("Notebook Agendado"), null);

    fireEvent.click(screen.getByRole("button", { name: /Devolver/i }));
    await waitFor(() => assert.deepEqual(returned, ["MOV-0010"]));

    fireEvent.click(screen.getByRole("tab", { name: /Agendadas/i }));
    assert.ok(screen.getByText("Notebook Agendado"));
    assert.equal(screen.queryByText("Projetor Atrasado"), null);
  });

  it("CategorySelector: busca, autocompleta, confirma criação em modal e trata erro de criação", async () => {
    let failCreate = true;
    const createdNames: string[] = [];

    const Wrapper = () => {
      const [selectedValue, setSelectedValue] = useState("");
      return (
        <div>
          <label htmlFor="cat-select">Categoria</label>
          <CategorySelector
            id="cat-select"
            value={selectedValue}
            onChange={(next) => {
              setSelectedValue(next);
            }}
            categories={[makeCategory({ id: 1, name: "Notebook", is_default: 1 }), makeCategory({ id: 2, name: "Monitor" })]}
            suggestedNames={["Projetor"]}
            onCreateCategory={async (payload) => {
              if (failCreate) throw new Error("Falha ao criar categoria");
              createdNames.push(payload.name);
              return makeCategory({ id: 9, name: payload.name });
            }}
          />
        </div>
      );
    };

    render(<Wrapper />);
    fireEvent.click(screen.getByRole("button", { name: "Categoria" }));
    fireEvent.change(screen.getByPlaceholderText("Pesquisar categoria..."), { target: { value: "mon" } });
    assert.ok(screen.getByRole("option", { name: "Monitor" }));
    assert.equal(screen.queryByRole("option", { name: /Notebook/i }), null);

    fireEvent.change(screen.getByPlaceholderText("Pesquisar categoria..."), { target: { value: "Perif" } });
    fireEvent.click(screen.getByRole("option", { name: /Usar .*Perif.* manualmente/i }));
    fireEvent.click(screen.getByRole("button", { name: /Criar categoria/i }));

    const confirmModal = screen.getByRole("dialog", { name: /Confirmar criação de categoria/i });
    fireEvent.click(within(confirmModal).getByRole("button", { name: /Sim, criar categoria/i }));
    await waitFor(() => assert.ok(within(confirmModal).getByRole("alert").textContent?.includes("Falha ao criar categoria")));

    failCreate = false;
    fireEvent.click(within(confirmModal).getByRole("button", { name: /Sim, criar categoria/i }));
    await waitFor(() => assert.deepEqual(createdNames, ["Perif"]));
  });

  it("Inventário: alterna para catálogo de equipamentos e cadastra equipamento com Categoria", async () => {
    const created: Array<Record<string, unknown>> = [];
    render(
      <AcervoSetoresPage
        sectors={[makeSector({ id: 1, name: "TI" })]}
        equipments={[makeEquipment({ id: 1, name: "ThinkPad X1", category: "Notebook" })]}
        movements={[]}
        suggestions={emptySuggestions}
        onSelectMovement={() => {}}
        onMoveEquipment={() => {}}
        onCreateEquipment={async (payload) => {
          created.push(payload);
        }}
        onUpdateEquipment={async () => {}}
        onReturnToOwner={async () => {}}
        onCreateSector={async (p) => makeSector({ id: 8, name: p.name })}
        onPrintDossier={() => {}}
        onPrintEquipmentReport={() => {}}
        onPrintEquipmentReceipt={() => {}}
      />
    );

    fireEvent.click(screen.getByRole("tab", { name: /Catálogo opcional/i }));
    assert.ok(screen.getByText("ThinkPad X1"));

    fireEvent.click(screen.getByRole("button", { name: /Novo equipamento/i }));
    const modal = screen.getByRole("dialog", { name: /Novo equipamento/i });
    const inputs = within(modal).getAllByRole("textbox");
    fireEvent.change(inputs[0], { target: { value: "Dell U2422H" } });
    fireEvent.submit(within(modal).getByRole("button", { name: "Cadastrar" }).closest("form")!);

    await waitFor(() => assert.equal(created.length, 1));
    assert.equal(created[0].name, "Dell U2422H");
  });

  it("LoginPage: fixa usuário admin no setup inicial, valida senhas e exibe erro no login", async () => {
    let setupCalls = 0;
    const { rerender } = render(
      <LoginPage
        needsSetup
        settings={publicSettings}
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

    fireEvent.change(screen.getByLabelText(/^Senha \(mín\. 8 caracteres\)/i), { target: { value: "123" } });
    fireEvent.change(screen.getByLabelText(/Confirmar senha/i), { target: { value: "123" } });
    fireEvent.submit(screen.getByRole("button", { name: /Criar primeiro usuário/i }).closest("form")!);

    await waitFor(() => {
      assert.ok(screen.getByRole("alert").textContent?.includes("mínimo 8 caracteres"));
    });
    assert.equal(setupCalls, 0);

    rerender(
      <LoginPage
        needsSetup={false}
        settings={publicSettings}
        onLogin={async () => {
          throw new ApiError("Usuário ou senha inválidos.", 401);
        }}
        onSetupInitial={async () => {}}
        onRestoreInitial={async () => ({ restored_users: 0, restored_equipments: 0, restored_movements: 0 })}
      />
    );

    fireEvent.change(screen.getByLabelText(/Usuário/i), { target: { value: "tecnico1" } });
    fireEvent.change(screen.getByLabelText(/Senha/i), { target: { value: "errada" } });
    fireEvent.submit(screen.getByRole("button", { name: "Entrar" }).closest("form")!);

    await waitFor(() => {
      assert.ok(screen.getByRole("alert").textContent?.includes("Usuário ou senha inválidos."));
    });
  });

  it("Equipe (UsuariosPage): exibe selo Conta principal em @admin e checkboxes Acesso:", async () => {
    const { UsuariosPage } = await import("../src/pages/UsuariosPage");
    render(
      <UsuariosPage
        users={[
          {
            id: 1,
            full_name: "Administrador",
            username: "admin",
            role: "admin",
            permissions: {
              painel: true,
              movimentacoes: true,
              calendario: true,
              inventario: true,
              cadastros: true,
              equipe: true,
              auditoria: true,
              instituicao: true,
              backup: true
            },
            active: 1,
            must_change_password: 0,
            last_login_at: NOW,
            password_changed_at: NOW,
            created_at: NOW,
            updated_at: NOW
          }
        ]}
        currentUser={{
          id: 1,
          username: "admin",
          full_name: "Administrador",
          role: "admin",
          must_change_password: false,
          last_login_at: NOW
        }}
        online
        onRefresh={async () => {}}
      />
    );

    assert.ok(screen.getByRole("heading", { name: "Equipe" }));
    assert.ok(screen.getByText("Conta principal"));
    assert.ok(screen.getAllByText(/Acesso:/i).length >= 1);
    assert.ok(screen.getByRole("checkbox", { name: /Auditoria/i }));
    assert.ok(screen.getByRole("checkbox", { name: /Instituição/i }));
  });
});
