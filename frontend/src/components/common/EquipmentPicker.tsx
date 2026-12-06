import { Check, Search, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import type { CatalogEquipment, MovementItem, MovementType } from "../../types";
import { BLOCKED_CONDITIONS, CONDITION_LABELS, conditionStyle } from "../../types/labels";

export interface EquipmentSelection {
  equipment_id: number | null;
  equipment_name: string;
  patrimony: string;
  category?: string;
}

interface EquipmentPickerProps {
  id?: string;
  equipments: CatalogEquipment[];
  movements: MovementItem[];
  movementType?: MovementType;
  isScheduled?: boolean;
  value: EquipmentSelection;
  onChange: (value: EquipmentSelection) => void;
  editingMovementId?: number;
}

/**
 * Permite digitar diretamente o nome de qualquer item (sem exigir cadastro prévio no catálogo)
 * ou selecionar um equipamento já cadastrado no inventário para preencher patrimônio e categoria.
 */
export function EquipmentPicker({
  id,
  equipments,
  movements,
  movementType = "entrada",
  isScheduled = false,
  value,
  onChange,
  editingMovementId
}: EquipmentPickerProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [open, setOpen] = useState(false);

  const openByEquipment = useMemo(() => {
    const map = new Map<number, MovementItem>();
    for (const m of movements) {
      if (
        m.equipment_id &&
        m.movement_type === "saida" &&
        m.status === "em_uso" &&
        m.id !== editingMovementId
      ) {
        map.set(m.equipment_id, m);
      }
    }
    return map;
  }, [movements, editingMovementId]);

  const selected = value.equipment_id ? equipments.find((e) => e.id === value.equipment_id) : undefined;

  const unavailableReason = (eq: CatalogEquipment): string | null => {
    if (movementType !== "saida" || isScheduled) return null;
    const out = openByEquipment.get(eq.id);
    if (out) return `Fora em ${out.document_code} (${out.destination_name || out.sector_name})`;
    if (BLOCKED_CONDITIONS.includes(eq.condition_status)) return CONDITION_LABELS[eq.condition_status];
    return null;
  };

  const q = value.equipment_name.trim().toLowerCase();
  const results = equipments
    .filter((e) => e.active === 1 || e.id === value.equipment_id)
    .filter(
      (e) =>
        !q ||
        e.name.toLowerCase().includes(q) ||
        (e.patrimony || "").toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    )
    .sort((a, b) => Number(Boolean(unavailableReason(a))) - Number(Boolean(unavailableReason(b))) || a.name.localeCompare(b.name, "pt-BR"))
    .slice(0, 12);

  const choose = (eq: CatalogEquipment) => {
    onChange({
      equipment_id: eq.id,
      equipment_name: eq.name,
      patrimony: eq.patrimony || "",
      category: eq.category || ""
    });
    setOpen(false);
  };

  if (selected && !open) {
    return (
      <div className="tw-card px-3 py-2 flex items-center justify-between gap-2" style={{ backgroundColor: "var(--bg)" }}>
        <div className="min-w-0">
          <div className="text-sm font-semibold truncate">{selected.name}</div>
          <div className="text-xs flex flex-wrap items-center gap-2" style={{ color: "var(--text-muted)" }}>
            {selected.patrimony && <span className="font-mono">{selected.patrimony}</span>}
            {selected.category && <span>{selected.category}</span>}
            <span className="tw-badge" style={conditionStyle(selected.condition_status)}>
              {CONDITION_LABELS[selected.condition_status]}
            </span>
          </div>
        </div>
        <div className="flex gap-1.5 shrink-0">
          <button type="button" className="tw-btn tw-btn-sm" onClick={() => setOpen(true)}>
            Trocar
          </button>
          <button
            type="button"
            className="tw-btn tw-btn-sm"
            aria-label="Desvincular do catálogo"
            onClick={() => onChange({ equipment_id: null, equipment_name: "", patrimony: "", category: "" })}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative space-y-1.5">
      <div className="relative">
        <Search
          className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: "var(--text-muted)" }}
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          required
          autoComplete="off"
          value={value.equipment_name}
          onChange={(e) => {
            onChange({ ...value, equipment_id: null, equipment_name: e.target.value });
            setOpen(true);
          }}
          onFocus={() => {
            if (equipments.length > 0) setOpen(true);
          }}
          placeholder="Ex.: Computador Sala 12, Projetor Epson, Cabo HDMI..."
          className="tw-input"
          style={{ paddingLeft: "2.25rem", paddingRight: selected || value.equipment_name ? "2.25rem" : undefined }}
          aria-controls={open && results.length > 0 ? `${inputId}-list` : undefined}
        />
        {value.equipment_name && (
          <button
            type="button"
            aria-label="Limpar item"
            onClick={() => {
              onChange({ equipment_id: null, equipment_name: "", patrimony: "", category: "" });
              setOpen(false);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && results.length > 0 && (
        <div className="tw-card max-h-56 overflow-auto divide-y" style={{ borderColor: "var(--border)" }}>
          <div className="px-3 py-1.5 flex items-center justify-between text-[11px]" style={{ color: "var(--text-muted)", backgroundColor: "var(--surface-alt)" }}>
            <span>Sugestões do catálogo (opcional — continue digitando para item avulso)</span>
            <button type="button" className="font-semibold underline cursor-pointer" onClick={() => setOpen(false)}>
              Fechar
            </button>
          </div>
          <ul id={`${inputId}-list`} role="listbox" className="divide-y" style={{ borderColor: "var(--border)" }}>
            {results.map((eq) => {
              const reason = unavailableReason(eq);
              return (
                <li key={eq.client_uuid} role="option" aria-selected={eq.id === value.equipment_id} aria-disabled={Boolean(reason)}>
                  <button
                    type="button"
                    disabled={Boolean(reason)}
                    onClick={() => choose(eq)}
                    className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ opacity: reason ? 0.55 : 1 }}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium truncate">{eq.name}</span>
                      <span className="block text-xs truncate" style={{ color: "var(--text-muted)" }}>
                        {[eq.patrimony, eq.category].filter(Boolean).join(" · ") || "Sem patrimônio"}
                        {reason ? ` — ${reason}` : ""}
                      </span>
                    </span>
                    {eq.id === value.equipment_id ? (
                      <Check className="w-4 h-4 shrink-0" style={{ color: "var(--ok)" }} aria-hidden="true" />
                    ) : (
                      <span className="tw-badge shrink-0" style={conditionStyle(eq.condition_status)}>
                        {CONDITION_LABELS[eq.condition_status]}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
