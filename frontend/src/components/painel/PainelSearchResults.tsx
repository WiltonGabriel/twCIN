import type { CatalogEquipment, MovementItem } from "../../types";
import {
  CONDITION_LABELS,
  conditionStyle,
  movementFlowSummary,
  movementStatusLabel,
  movementStatusStyle
} from "../../types/labels";

interface PainelSearchResultsProps {
  matchedMovements: MovementItem[];
  matchedEquipments: CatalogEquipment[];
  onSelectMovement: (m: MovementItem) => void;
}

export function PainelSearchResults({
  matchedMovements,
  matchedEquipments,
  onSelectMovement
}: PainelSearchResultsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <section className="tw-card p-4 space-y-2.5">
        <h2 className="text-sm font-semibold">Movimentações encontradas ({matchedMovements.length})</h2>
        {matchedMovements.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>Nenhuma movimentação encontrada.</p>
        ) : (
          <ul className="space-y-1.5">
            {matchedMovements.map((m) => (
              <li key={m.client_uuid}>
                <button
                  type="button"
                  onClick={() => onSelectMovement(m)}
                  className="w-full text-left tw-card px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                  style={{ backgroundColor: "var(--bg)" }}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">
                      <span className="font-mono text-xs mr-1.5" style={{ color: "var(--text-muted)" }}>{m.document_code}</span>
                      {m.equipment_name}
                    </div>
                    <div className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                      {movementFlowSummary(m)}
                      {m.reason ? ` · ${m.reason}` : ""}
                    </div>
                  </div>
                  <span className="tw-badge shrink-0" style={movementStatusStyle(m)}>
                    {movementStatusLabel(m)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="tw-card p-4 space-y-2.5">
        <h2 className="text-sm font-semibold">Catálogo de equipamentos ({matchedEquipments.length})</h2>
        {matchedEquipments.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>Nenhum equipamento no catálogo corresponde.</p>
        ) : (
          <ul className="space-y-1.5">
            {matchedEquipments.map((eq) => (
              <li
                key={eq.client_uuid}
                className="tw-card px-3 py-2.5 flex items-center justify-between gap-2"
                style={{ backgroundColor: "var(--bg)" }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{eq.name}</div>
                  <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {[eq.patrimony, eq.category, eq.origin].filter(Boolean).join(" · ") || "Sem patrimônio"}
                  </div>
                </div>
                <span className="tw-badge shrink-0" style={conditionStyle(eq.condition_status)}>
                  {CONDITION_LABELS[eq.condition_status]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
