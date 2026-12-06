import type { CatalogEquipment, CatalogSector, MovementItem, MovementStatus, SuggestionsPayload } from "../../types";
import { CATEGORY_PRESETS, ENTRY_STAGE_STATUSES, MOVEMENT_STATUS_LABELS, REASON_PRESETS_BY_TYPE } from "../../types/labels";
import { EquipmentPicker } from "../common/EquipmentPicker";
import { SectorSelector } from "../common/SectorSelector";
import type { MovementFormState } from "./formState";

interface MovementFlowFieldsProps {
  listBaseId: string;
  form: MovementFormState;
  setForm: React.Dispatch<React.SetStateAction<MovementFormState>>;
  equipments: CatalogEquipment[];
  movements: MovementItem[];
  sectors: CatalogSector[];
  suggestions: SuggestionsPayload;
  locationOptions: string[];
  editingMovementId?: number;
  onCreateSector: (payload: { name: string; is_default?: boolean }) => Promise<CatalogSector>;
}

export function MovementFlowFields({
  listBaseId,
  form,
  setForm,
  equipments,
  movements,
  sectors,
  suggestions,
  locationOptions,
  editingMovementId,
  onCreateSector
}: MovementFlowFieldsProps) {
  const activeSectorNames = suggestions.sectors.map((s) => s.name);
  const categoryOptions = Array.from(new Set([...CATEGORY_PRESETS, ...suggestions.categories.map((c) => c.name)]));
  const reasonPresets = REASON_PRESETS_BY_TYPE[form.movementType];

  return (
    <>
      <div className="space-y-3 p-3.5 rounded-lg border" style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}>
        <div>
          <label htmlFor={`${listBaseId}-item`} className="tw-label">
            Item / equipamento <span aria-hidden="true">*</span>
          </label>
          <EquipmentPicker
            id={`${listBaseId}-item`}
            equipments={equipments}
            movements={movements}
            movementType={form.movementType}
            isScheduled={form.timing === "agendada"}
            value={form.equipment}
            editingMovementId={editingMovementId}
            onChange={(eq) =>
              setForm((prev) => ({
                ...prev,
                equipment: eq,
                category: eq.category || prev.category
              }))
            }
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label htmlFor={`${listBaseId}-cat`} className="tw-label">Categoria</label>
            <input
              id={`${listBaseId}-cat`}
              list={`${listBaseId}-cats`}
              value={form.category}
              onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
              placeholder="Computador, projetor..."
              className="tw-input"
            />
            <datalist id={`${listBaseId}-cats`}>
              {categoryOptions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor={`${listBaseId}-pat`} className="tw-label">Patrimônio (opcional)</label>
            <input
              id={`${listBaseId}-pat`}
              value={form.equipment.patrimony}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, equipment: { ...prev.equipment, patrimony: e.target.value } }))
              }
              placeholder="PAT-0000"
              className="tw-input font-mono"
            />
          </div>
          <div>
            <label htmlFor={`${listBaseId}-serial`} className="tw-label">Nº de série (opcional)</label>
            <input
              id={`${listBaseId}-serial`}
              value={form.serialNumber}
              onChange={(e) => setForm((prev) => ({ ...prev, serialNumber: e.target.value }))}
              placeholder="Opcional"
              className="tw-input font-mono"
            />
          </div>
        </div>
      </div>

      <div>
        <label htmlFor={`${listBaseId}-reason`} className="tw-label">
          Motivo da movimentação
        </label>
        <input
          id={`${listBaseId}-reason`}
          list={`${listBaseId}-reasons`}
          value={form.reason}
          onChange={(e) => setForm((prev) => ({ ...prev, reason: e.target.value }))}
          placeholder={
            form.movementType === "entrada"
              ? "Ex.: Computador apresentou falha em sala de aula"
              : form.movementType === "saida"
                ? "Ex.: Empréstimo para apresentação ou substituição"
                : "Ex.: Remanejamento entre departamentos"
          }
          className="tw-input"
        />
        <datalist id={`${listBaseId}-reasons`}>
          {suggestions.reasons.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {reasonPresets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, reason: preset }))}
              className="px-2.5 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer"
              style={
                form.reason === preset
                  ? { backgroundColor: "var(--brand-soft)", borderColor: "var(--brand)", color: "var(--brand)" }
                  : { backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--text-muted)" }
              }
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {form.movementType === "entrada" && (
          <>
            <div>
              <label htmlFor={`${listBaseId}-origin`} className="tw-label">Departamento / origem</label>
              <SectorSelector
                id={`${listBaseId}-origin`}
                value={form.originName}
                onChange={(name) => setForm((prev) => ({ ...prev, originName: name, departmentName: name }))}
                sectors={sectors}
                suggestedNames={activeSectorNames}
                onCreateSector={onCreateSector}
              />
            </div>
            <div>
              <label htmlFor={`${listBaseId}-orig-loc`} className="tw-label">Local / sala de origem</label>
              <input
                id={`${listBaseId}-orig-loc`}
                list={`${listBaseId}-locs`}
                value={form.originLocation}
                onChange={(e) => setForm((prev) => ({ ...prev, originLocation: e.target.value }))}
                placeholder="Ex.: Sala 104, Laboratório..."
                className="tw-input"
              />
            </div>
          </>
        )}

        {form.movementType === "saida" && (
          <>
            <div>
              <label htmlFor={`${listBaseId}-dest`} className="tw-label">Departamento / destino</label>
              <SectorSelector
                id={`${listBaseId}-dest`}
                value={form.destinationName}
                onChange={(name) => setForm((prev) => ({ ...prev, destinationName: name, departmentName: name }))}
                sectors={sectors}
                suggestedNames={activeSectorNames}
                onCreateSector={onCreateSector}
              />
            </div>
            <div>
              <label htmlFor={`${listBaseId}-dest-loc`} className="tw-label">Local / sala de destino</label>
              <input
                id={`${listBaseId}-dest-loc`}
                list={`${listBaseId}-locs`}
                value={form.destinationLocation}
                onChange={(e) => setForm((prev) => ({ ...prev, destinationLocation: e.target.value }))}
                placeholder="Sala ou ambiente (opcional)"
                className="tw-input"
              />
            </div>
          </>
        )}

        {form.movementType === "transferencia" && (
          <>
            <div>
              <label htmlFor={`${listBaseId}-tr-origin`} className="tw-label">Origem</label>
              <SectorSelector
                id={`${listBaseId}-tr-origin`}
                value={form.originName}
                onChange={(name) => setForm((prev) => ({ ...prev, originName: name }))}
                sectors={sectors}
                suggestedNames={activeSectorNames}
                onCreateSector={onCreateSector}
              />
            </div>
            <div>
              <label htmlFor={`${listBaseId}-tr-dest`} className="tw-label">Destino</label>
              <SectorSelector
                id={`${listBaseId}-tr-dest`}
                value={form.destinationName}
                onChange={(name) => setForm((prev) => ({ ...prev, destinationName: name, departmentName: name }))}
                sectors={sectors}
                suggestedNames={activeSectorNames}
                onCreateSector={onCreateSector}
              />
            </div>
            <div>
              <label htmlFor={`${listBaseId}-tr-oloc`} className="tw-label">Local de origem</label>
              <input
                id={`${listBaseId}-tr-oloc`}
                list={`${listBaseId}-locs`}
                value={form.originLocation}
                onChange={(e) => setForm((prev) => ({ ...prev, originLocation: e.target.value }))}
                placeholder="Sala anterior (opcional)"
                className="tw-input"
              />
            </div>
            <div>
              <label htmlFor={`${listBaseId}-tr-dloc`} className="tw-label">Local de destino</label>
              <input
                id={`${listBaseId}-tr-dloc`}
                list={`${listBaseId}-locs`}
                value={form.destinationLocation}
                onChange={(e) => setForm((prev) => ({ ...prev, destinationLocation: e.target.value }))}
                placeholder="Nova sala (opcional)"
                className="tw-input"
              />
            </div>
          </>
        )}

        <datalist id={`${listBaseId}-locs`}>
          {locationOptions.map((loc) => (
            <option key={loc} value={loc} />
          ))}
        </datalist>

        <div>
          <label htmlFor={`${listBaseId}-person`} className="tw-label">
            {form.movementType === "entrada" ? "Entregue por (pessoa)" : "Responsável / recebido por"}
          </label>
          <input
            id={`${listBaseId}-person`}
            list={`${listBaseId}-people`}
            value={form.contactPerson}
            onChange={(e) => setForm((prev) => ({ ...prev, contactPerson: e.target.value }))}
            placeholder="Opcional"
            className="tw-input"
          />
          <datalist id={`${listBaseId}-people`}>
            {suggestions.people.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </div>

        {form.movementType === "entrada" && form.timing === "realizada" && (
          <div>
            <label htmlFor={`${listBaseId}-stage`} className="tw-label">Situação inicial no TI</label>
            <select
              id={`${listBaseId}-stage`}
              value={form.initialStage}
              onChange={(e) => setForm((prev) => ({ ...prev, initialStage: e.target.value as MovementStatus }))}
              className="tw-input"
            >
              {ENTRY_STAGE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {MOVEMENT_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
        )}

        {form.movementType === "saida" && (
          <div className="space-y-1.5">
            <label className="tw-label">Modalidade da saída</label>
            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={form.isPermanent}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    isPermanent: e.target.checked,
                    hasDue: e.target.checked ? false : prev.hasDue
                  }))
                }
              />
              <span>Instalação / entrega fixa (sem prazo de devolução)</span>
            </label>
          </div>
        )}
      </div>
    </>
  );
}
