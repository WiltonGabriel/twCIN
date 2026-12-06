import type { DatabaseSync } from "node:sqlite";
import { listCatalogCategories } from "./categories.service.js";
import { listCatalogEquipments } from "./equipments.service.js";
import { listCatalogLocations } from "./locations.service.js";
import { listCatalogSectors } from "./sectors.service.js";
import type { CatalogNamedRow, SuggestionsPayload } from "./types.js";

const DEFAULT_CATEGORIES = [
  "Computador / Desktop",
  "Notebook",
  "Monitor",
  "Projetor",
  "Impressora",
  "Periférico",
  "Cabo / Adaptador",
  "Rede / Switch",
  "Caixa de som",
  "Outro"
];

const DEFAULT_REASONS = [
  "Problema em sala de aula",
  "Manutenção / verificação",
  "Formatação / configuração",
  "Empréstimo para evento ou aula",
  "Substituição temporária",
  "Instalação em sala / setor",
  "Remanejamento entre setores",
  "Devolução ao setor"
];

function collectNamedSuggestions(
  catalogRows: CatalogNamedRow[],
  inactiveNames: Set<string>,
  historicalRows: Array<{ name: string }>
): Array<{ id: number | null; name: string; is_default: boolean }> {
  const map = new Map<string, { id: number | null; name: string; is_default: boolean }>();
  for (const item of catalogRows) {
    map.set(item.name.toLowerCase(), {
      id: item.id,
      name: item.name,
      is_default: item.is_default === 1
    });
  }
  for (const row of historicalRows) {
    const trimmed = row.name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!map.has(key) && !inactiveNames.has(key)) {
      map.set(key, { id: null, name: trimmed, is_default: false });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.is_default !== b.is_default) return a.is_default ? -1 : 1;
    return a.name.localeCompare(b.name, "pt-BR");
  });
}

export function getSuggestions(db: DatabaseSync): SuggestionsPayload {
  const catEquips = listCatalogEquipments(db, false);
  const equipmentMap = new Map<string, { id: number | null; name: string; patrimony: string; category?: string }>();

  for (const eq of catEquips) {
    const pat = eq.patrimony || "";
    const key = `${eq.name.toLowerCase()}|${pat.toLowerCase()}`;
    equipmentMap.set(key, { id: eq.id, name: eq.name, patrimony: pat, category: eq.category });
  }

  // Itens desativados no catálogo não devem "voltar" pelas sugestões vindas do histórico.
  const inactiveEquipKeys = new Set(
    (
      db
        .prepare("SELECT name, patrimony FROM catalog_equipments WHERE active = 0")
        .all() as Array<{ name: string; patrimony: string | null }>
    ).map((eq) => `${eq.name.toLowerCase()}|${(eq.patrimony || "").toLowerCase()}`)
  );
  const inactiveSectorNames = new Set(
    (db.prepare("SELECT name FROM catalog_sectors WHERE active = 0").all() as Array<{ name: string }>).map(
      (s) => s.name.toLowerCase()
    )
  );
  const inactiveCategoryNames = new Set(
    (db.prepare("SELECT name FROM catalog_categories WHERE active = 0").all() as Array<{ name: string }>).map(
      (c) => c.name.toLowerCase()
    )
  );
  const inactiveLocationNames = new Set(
    (db.prepare("SELECT name FROM catalog_locations WHERE active = 0").all() as Array<{ name: string }>).map(
      (l) => l.name.toLowerCase()
    )
  );

  const recentEqRows = db
    .prepare("SELECT equipment_name, patrimony, category FROM movements WHERE equipment_name != ''")
    .all() as Array<{ equipment_name: string; patrimony: string; category: string }>;

  for (const row of recentEqRows) {
    const key = `${row.equipment_name.toLowerCase()}|${(row.patrimony || "").toLowerCase()}`;
    if (!equipmentMap.has(key) && !inactiveEquipKeys.has(key)) {
      equipmentMap.set(key, {
        id: null,
        name: row.equipment_name,
        patrimony: row.patrimony || "",
        category: row.category || ""
      });
    }
  }

  const recentSectorRows = db
    .prepare(`
      SELECT DISTINCT sector_name AS name FROM movements WHERE sector_name != ''
      UNION
      SELECT DISTINCT department_name AS name FROM movements WHERE department_name != ''
      UNION
      SELECT DISTINCT origin_name AS name FROM movements WHERE origin_name != '' AND origin_name NOT IN ('Setor de TI', 'Não informado')
      UNION
      SELECT DISTINCT destination_name AS name FROM movements WHERE destination_name != '' AND destination_name NOT IN ('Setor de TI', 'Não informado')
    `)
    .all() as Array<{ name: string }>;

  const recentCategoryRows = [
    ...DEFAULT_CATEGORIES.map((name) => ({ name })),
    ...(
      db
        .prepare(`
          SELECT DISTINCT TRIM(category) AS name FROM catalog_equipments WHERE TRIM(category) != ''
          UNION
          SELECT DISTINCT TRIM(category) AS name FROM movements WHERE TRIM(category) != ''
        `)
        .all() as Array<{ name: string }>
    )
  ];

  const locationSet = new Set<string>();
  for (const loc of listCatalogLocations(db, false)) {
    locationSet.add(loc.name);
  }
  const recentLocRows = db
    .prepare(`
      SELECT DISTINCT install_location AS name FROM movements WHERE install_location != ''
      UNION
      SELECT DISTINCT origin_location AS name FROM movements WHERE origin_location != ''
      UNION
      SELECT DISTINCT destination_location AS name FROM movements WHERE destination_location != ''
    `)
    .all() as Array<{ name: string }>;
  for (const row of recentLocRows) {
    if (!inactiveLocationNames.has(row.name.toLowerCase())) {
      locationSet.add(row.name);
    }
  }

  const peopleSet = new Set<string>();
  const peopleRows = db
    .prepare(`
      SELECT DISTINCT received_by AS name FROM movements WHERE received_by != ''
      UNION
      SELECT DISTINCT contact_person AS name FROM movements WHERE contact_person != ''
      UNION
      SELECT DISTINCT return_person AS name FROM movements WHERE return_person != ''
      UNION
      SELECT DISTINCT received_from AS name FROM catalog_equipments WHERE received_from != ''
      UNION
      SELECT DISTINCT owner_received_by AS name FROM catalog_equipments WHERE owner_received_by != ''
    `)
    .all() as Array<{ name: string }>;
  for (const row of peopleRows) {
    peopleSet.add(row.name);
  }

  const reasonSet = new Set<string>(DEFAULT_REASONS);
  const reasonRows = db
    .prepare(`
      SELECT DISTINCT reason AS name FROM movements WHERE reason != ''
      UNION
      SELECT DISTINCT reason AS name FROM catalog_equipments WHERE reason != ''
    `)
    .all() as Array<{ name: string }>;
  for (const row of reasonRows) {
    reasonSet.add(row.name);
  }

  return {
    equipments: Array.from(equipmentMap.values()).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    sectors: collectNamedSuggestions(listCatalogSectors(db, false), inactiveSectorNames, recentSectorRows),
    categories: collectNamedSuggestions(listCatalogCategories(db, false), inactiveCategoryNames, recentCategoryRows),
    locations: Array.from(locationSet).sort((a, b) => a.localeCompare(b, "pt-BR")),
    people: Array.from(peopleSet).sort((a, b) => a.localeCompare(b, "pt-BR")),
    reasons: Array.from(reasonSet)
  };
}
