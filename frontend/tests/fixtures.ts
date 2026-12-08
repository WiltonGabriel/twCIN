import type {
  AuthUser,
  CatalogCategory,
  CatalogEquipment,
  CatalogLocation,
  CatalogSector,
  MovementEventItem,
  MovementItem,
  PublicSettings,
  SuggestionsPayload,
  TiUser
} from "../src/types";
import { FULL_PERMISSIONS } from "../src/types/permissions";

export const TEST_NOW = "2026-11-10T10:00:00.000Z";

export function makeUser(overrides?: Partial<TiUser>): TiUser {
  return {
    id: 1,
    full_name: "Administrador",
    username: "admin",
    role: "admin",
    permissions: { ...FULL_PERMISSIONS },
    active: 1,
    must_change_password: 0,
    last_login_at: TEST_NOW,
    password_changed_at: TEST_NOW,
    created_at: TEST_NOW,
    updated_at: TEST_NOW,
    ...overrides
  };
}

export function makeAuthUser(overrides?: Partial<AuthUser>): AuthUser {
  return {
    id: 1,
    username: "admin",
    full_name: "Administrador",
    role: "admin",
    permissions: { ...FULL_PERMISSIONS },
    must_change_password: false,
    last_login_at: TEST_NOW,
    ...overrides
  };
}

export function makeEquipment(overrides?: Partial<CatalogEquipment>): CatalogEquipment {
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
    received_at: TEST_NOW,
    reason: "",
    notes: "",
    active: 1,
    version: 1,
    created_by_id: 1,
    created_by_name: "Admin",
    updated_by_id: 1,
    updated_by_name: "Admin",
    created_at: TEST_NOW,
    updated_at: TEST_NOW,
    ...overrides
  };
}

export function makeSector(overrides?: Partial<CatalogSector>): CatalogSector {
  return {
    id: 1,
    name: "Secretaria Acadêmica",
    is_default: 0,
    active: 1,
    created_at: TEST_NOW,
    updated_at: TEST_NOW,
    ...overrides
  };
}

export function makeCategory(overrides?: Partial<CatalogCategory>): CatalogCategory {
  return {
    id: 1,
    name: "Notebook",
    is_default: 0,
    active: 1,
    created_at: TEST_NOW,
    updated_at: TEST_NOW,
    ...overrides
  };
}

export function makeLocation(overrides?: Partial<CatalogLocation>): CatalogLocation {
  return {
    id: 1,
    name: "Sala 104",
    sector_id: 1,
    active: 1,
    created_at: TEST_NOW,
    ...overrides
  };
}

export function makeMovement(overrides?: Partial<MovementItem>): MovementItem {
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
    destination_location: "Sala 104",
    department_sector_id: 1,
    department_name: "Secretaria Acadêmica",
    sector_id: 1,
    sector_name: "Secretaria Acadêmica",
    install_location: "Sala 104",
    contact_person: "Maria",
    received_by: "Maria",
    reason: "Evento pedagógico",
    notes: "",
    status: "em_uso",
    is_permanent: 0,
    version: 1,
    out_at: TEST_NOW,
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
    created_at: TEST_NOW,
    updated_at: TEST_NOW,
    ...overrides
  };
}

export function makeMovementEvent(overrides?: Partial<MovementEventItem>): MovementEventItem {
  return {
    id: 1,
    movement_id: 10,
    event_type: "created",
    from_status: null,
    to_status: "em_uso",
    title: "Movimentação registrada",
    note: "",
    event_at: TEST_NOW,
    actor_id: 1,
    actor_name: "Administrador",
    created_at: TEST_NOW,
    ...overrides
  };
}

export function makeSettings(overrides?: Partial<PublicSettings>): PublicSettings {
  return {
    app_name: "twCIN",
    org_name: "Colégio Isaac Newton",
    org_subtitle: "Setor de TI",
    org_document: "CNPJ 00.000.000/0001-00",
    org_address: "Av. Central, 100",
    org_contact: "ti@cin.edu.br",
    loan_term_footer: "Assinatura obrigatória",
    loan_term_text: "Termo padrão de saída.",
    entry_term_text: "Termo padrão de entrada.",
    bg_opacity: 0.14,
    loan_default_days: 7,
    due_alert_days: 2,
    logo_data_url: null,
    bg_data_url: null,
    ...overrides
  };
}

export function makeSuggestions(overrides?: Partial<SuggestionsPayload>): SuggestionsPayload {
  return {
    equipments: [],
    sectors: [{ id: 1, name: "Secretaria Acadêmica" }],
    locations: ["Sala 104"],
    people: ["Maria"],
    categories: [{ id: 1, name: "Notebook" }],
    reasons: ["Manutenção preventiva"],
    ...overrides
  };
}

export interface RecordedRequest {
  url: string;
  method: string;
  body: unknown;
}

export function installFetchMock(
  handler: (req: RecordedRequest) => { status?: number; body: unknown }
): { calls: RecordedRequest[]; restore: () => void } {
  const prevFetch = globalThis.fetch;
  const calls: RecordedRequest[] = [];
  document.cookie = "twcin_csrf=test-csrf-token";

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    let body: unknown = undefined;
    if (typeof init?.body === "string" && init.body) {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }
    const req: RecordedRequest = { url, method, body };
    calls.push(req);
    const res = handler(req);
    const status = res.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => res.body
    } as Response;
  }) as typeof fetch;

  return {
    calls,
    restore: () => {
      globalThis.fetch = prevFetch;
    }
  };
}
