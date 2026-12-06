import { X } from "lucide-react";
import { useEffect, useRef, type FormEvent } from "react";
import type { CatalogSector, EquipmentCondition, EquipmentOwnership, SuggestionsPayload } from "../../types";
import { CONDITION_LABELS, MANUAL_CONDITIONS, OWNERSHIP_LABELS } from "../../types/labels";
import { findCatalogSector, SectorSelector } from "../common/SectorSelector";
import type { EquipmentFormState } from "./types";

interface EquipmentFormModalProps {
  mode: "create" | "edit";
  open: boolean;
  title: string;
  fields: EquipmentFormState | null;
  active?: boolean;
  disableStatusOrActive?: boolean;
  sectors: CatalogSector[];
  suggestions: SuggestionsPayload;
  saving: boolean;
  error: string | null;
  onChangeFields: (fields: EquipmentFormState) => void;
  onChangeActive?: (active: boolean) => void;
  onCreateSector: (payload: { name: string; is_default?: boolean }) => Promise<CatalogSector>;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export function EquipmentFormModal({
  mode,
  open,
  title,
  fields,
  active = true,
  disableStatusOrActive = false,
  sectors,
  suggestions,
  saving,
  error,
  onChangeFields,
  onChangeActive,
  onCreateSector,
  onSubmit,
  onClose
}: EquipmentFormModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const handleClose = () => {
      d.returnValue = "";
      onClose();
    };
    d.addEventListener("close", handleClose);
    return () => d.removeEventListener("close", handleClose);
  }, [onClose]);

  const titleId = mode === "create" ? "new-eq-title" : "edit-eq-title";

  return (
    <dialog ref={ref} aria-labelledby={titleId} className="m-auto w-[min(96vw,600px)] max-h-[90vh] rounded-xl p-0 overflow-auto shadow-xl">
      {fields && (
        <form onSubmit={onSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--border)" }}>
            <h2 id={titleId} className="text-base font-semibold">{title}</h2>
            <button type="button" aria-label="Fechar" className="tw-btn tw-btn-sm" onClick={onClose}>
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="tw-label">Nome *</label>
              <input
                required
                value={fields.name}
                onChange={(e) => onChangeFields({ ...fields, name: e.target.value })}
                className="tw-input"
              />
            </div>
            <div>
              <label className="tw-label">Patrimônio</label>
              <input
                value={fields.patrimony}
                onChange={(e) => onChangeFields({ ...fields, patrimony: e.target.value })}
                className="tw-input font-mono"
              />
            </div>
            <div>
              <label className="tw-label">Categoria</label>
              <input
                value={fields.category}
                onChange={(e) => onChangeFields({ ...fields, category: e.target.value })}
                className="tw-input"
              />
            </div>
            <div>
              <label className="tw-label">Posse</label>
              <select
                value={fields.ownership_type}
                onChange={(e) => onChangeFields({ ...fields, ownership_type: e.target.value as EquipmentOwnership })}
                className="tw-input"
              >
                {(Object.keys(OWNERSHIP_LABELS) as EquipmentOwnership[]).map((k) => (
                  <option key={k} value={k}>{OWNERSHIP_LABELS[k]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="tw-label">Situação</label>
              <select
                value={fields.condition_status}
                disabled={disableStatusOrActive}
                onChange={(e) => onChangeFields({ ...fields, condition_status: e.target.value as EquipmentCondition })}
                className="tw-input"
              >
                {MANUAL_CONDITIONS.map((k) => (
                  <option key={k} value={k}>{CONDITION_LABELS[k]}</option>
                ))}
              </select>
            </div>

            {mode === "create" ? (
              <>
                <div className="sm:col-span-2">
                  <label className="tw-label">Setor de origem (opcional)</label>
                  <SectorSelector
                    id="new-eq-origin"
                    value={fields.origin}
                    onChange={(name) => {
                      const matched = findCatalogSector(sectors, name);
                      onChangeFields({
                        ...fields,
                        origin: name,
                        origin_sector_id: matched && matched.id > 0 ? matched.id : null
                      });
                    }}
                    sectors={sectors}
                    suggestedNames={suggestions.sectors.map((s) => s.name)}
                    onCreateSector={onCreateSector}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="tw-label">Observações</label>
                  <textarea
                    value={fields.notes}
                    onChange={(e) => onChangeFields({ ...fields, notes: e.target.value })}
                    className="tw-textarea"
                  />
                </div>
              </>
            ) : (
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    disabled={disableStatusOrActive}
                    onChange={(e) => onChangeActive?.(e.target.checked)}
                  />
                  <span>Ativo no catálogo</span>
                </label>
              </div>
            )}
          </div>
          {error && <div role="alert" className="text-sm" style={{ color: "var(--cin-red)" }}>{error}</div>}
          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
            <button type="button" className="tw-btn" onClick={onClose}>Cancelar</button>
            <button type="submit" disabled={saving} className="tw-btn tw-btn-primary">
              {saving ? "Salvando..." : mode === "create" ? "Cadastrar" : "Salvar"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
