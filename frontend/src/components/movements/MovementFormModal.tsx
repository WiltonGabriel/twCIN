import { ArrowLeftRight, CalendarClock, LogIn, LogOut, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { CreateMovementPayload, UpdateMovementPayload } from "../../hooks/sync";
import type {
  CatalogEquipment,
  CatalogLocation,
  CatalogSector,
  MovementItem,
  MovementType,
  SuggestionsPayload
} from "../../types";
import { dueDateToIso, toIso } from "../../utils/dateInput";
import { findCatalogSector } from "../common/SectorSelector";
import { buildMovementFormInitialState, type MovementFormInitial, type MovementFormState } from "./formState";
import { MovementFlowFields } from "./MovementFlowFields";
import { MovementTimingFields } from "./MovementTimingFields";

export type { MovementFormInitial };

interface MovementFormModalProps {
  open: boolean;
  initial: MovementFormInitial | null;
  equipments: CatalogEquipment[];
  movements: MovementItem[];
  sectors: CatalogSector[];
  locations: CatalogLocation[];
  suggestions: SuggestionsPayload;
  loanDefaultDays: number;
  onCreateSector: (payload: { name: string; is_default?: boolean }) => Promise<CatalogSector>;
  onCreate: (payload: CreateMovementPayload) => Promise<MovementItem | undefined>;
  onUpdate: (item: MovementItem, patch: UpdateMovementPayload) => Promise<void>;
  onClose: () => void;
}

export function MovementFormModal({
  open,
  initial,
  equipments,
  movements,
  sectors,
  locations,
  suggestions,
  loanDefaultDays,
  onCreateSector,
  onCreate,
  onUpdate,
  onClose
}: MovementFormModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const listBaseId = useId();

  const defaultSector =
    sectors.find((s) => s.active === 1 && s.is_default === 1)?.name ||
    suggestions.sectors.find((s) => s.is_default)?.name ||
    "";

  const [form, setForm] = useState<MovementFormState>(() =>
    buildMovementFormInitialState(initial, defaultSector, loanDefaultDays)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setForm(buildMovementFormInitialState(initial, defaultSector, loanDefaultDays));
    }
  }, [open, initial, defaultSector, loanDefaultDays]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const onDialogClose = () => {
      d.returnValue = "";
      onClose();
    };
    d.addEventListener("close", onDialogClose);
    return () => d.removeEventListener("close", onDialogClose);
  }, [onClose]);

  const switchType = (nextType: MovementType) => {
    setForm((prev) => {
      let originName = prev.originName;
      let destinationName = prev.destinationName;
      if (nextType === "entrada") {
        if (originName === "Setor de TI") originName = prev.departmentName || defaultSector;
        destinationName = "Setor de TI";
      } else if (nextType === "saida") {
        originName = "Setor de TI";
        if (destinationName === "Setor de TI") destinationName = prev.departmentName || defaultSector;
      } else {
        if (originName === "Setor de TI") originName = "";
        if (destinationName === "Setor de TI") destinationName = "";
      }
      return {
        ...prev,
        movementType: nextType,
        originName,
        destinationName,
        hasDue: nextType === "saida" && !prev.isPermanent && loanDefaultDays > 0 ? true : prev.hasDue && nextType === "saida"
      };
    });
  };

  const resolveSectorId = async (name: string): Promise<{ id: number | null; name: string }> => {
    const trimmed = name.trim();
    if (!trimmed || trimmed.toLowerCase() === "setor de ti" || trimmed.toLowerCase() === "não informado") {
      return { id: null, name: trimmed };
    }
    const existing = findCatalogSector(sectors, trimmed);
    if (existing) {
      return { id: existing.id > 0 ? existing.id : null, name: existing.name };
    }
    try {
      const created = await onCreateSector({ name: trimmed });
      return { id: created.id > 0 ? created.id : null, name: created.name };
    } catch {
      return { id: null, name: trimmed };
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.equipment.equipment_name.trim()) {
      setError("Informe o nome ou identificação do item.");
      return;
    }

    const isScheduled = form.timing === "agendada";
    let timestampIso: string | undefined;
    if (isScheduled || !form.autoNow) {
      const iso = toIso(form.date, form.time);
      if (!iso) {
        setError("Informe uma data e hora válidas.");
        return;
      }
      timestampIso = iso;
    }

    setSaving(true);
    setError(null);
    try {
      const [originRef, destRef, deptRef] = await Promise.all([
        resolveSectorId(form.originName),
        resolveSectorId(form.destinationName),
        resolveSectorId(
          form.departmentName.trim() ||
            (form.movementType === "entrada" ? form.originName : form.destinationName)
        )
      ]);

      const dueAt =
        form.movementType === "saida" && !form.isPermanent && form.hasDue
          ? dueDateToIso(form.dueDate)
          : form.movementType === "entrada" && form.hasDue && form.dueDate
            ? dueDateToIso(form.dueDate)
            : null;

      if (form.movementType === "saida" && !form.isPermanent && form.hasDue && !dueAt) {
        setError("Informe a previsão de devolução ou desmarque o prazo.");
        setSaving(false);
        return;
      }

      const payload: CreateMovementPayload = {
        movement_type: form.movementType,
        equipment_id: form.equipment.equipment_id,
        equipment_name: form.equipment.equipment_name.trim(),
        patrimony: form.equipment.patrimony.trim(),
        serial_number: form.serialNumber.trim(),
        category: form.category.trim() || form.equipment.category || "",
        origin_sector_id: originRef.id,
        origin_name: originRef.name,
        origin_location: form.originLocation.trim(),
        destination_sector_id: destRef.id,
        destination_name: destRef.name,
        destination_location: form.destinationLocation.trim(),
        department_sector_id: deptRef.id,
        department_name: deptRef.name,
        contact_person: form.contactPerson.trim(),
        reason: form.reason.trim(),
        notes: form.notes.trim(),
        is_permanent: form.movementType === "saida" ? form.isPermanent : false,
        due_at: dueAt,
        parent_movement_id: initial?.parentMovement?.id ?? null
      };

      if (isScheduled) {
        payload.status = "agendado";
        payload.scheduled_at = timestampIso;
        payload.out_at = timestampIso;
      } else {
        if (form.movementType === "entrada") payload.status = form.initialStage;
        if (timestampIso) payload.out_at = timestampIso;
      }

      if (initial?.mode === "edit" && initial.editingItem) {
        const editPatch: UpdateMovementPayload = {
          ...payload,
          status: isScheduled
            ? "agendado"
            : form.movementType === "entrada"
              ? form.initialStage
              : initial.editingItem.status === "agendado"
                ? form.movementType === "saida"
                  ? "em_uso"
                  : "concluido"
                : initial.editingItem.status,
          scheduled_at: isScheduled ? timestampIso ?? null : initial.editingItem.scheduled_at ?? null
        };
        await onUpdate(initial.editingItem, editPatch);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar movimentação.");
    } finally {
      setSaving(false);
    }
  };

  const locationOptions = Array.from(
    new Set([...locations.filter((l) => l.active === 1).map((l) => l.name), ...suggestions.locations])
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-auto w-[min(96vw,700px)] max-h-[92vh] rounded-xl p-0 overflow-auto shadow-xl"
    >
      {open && (
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--border)" }}>
            <div>
              <h2 id={titleId} className="text-base font-semibold">
                {initial?.mode === "edit"
                  ? `Editar ${initial.editingItem?.document_code}`
                  : initial?.parentMovement
                    ? `Encaminhar de ${initial.parentMovement.document_code}`
                    : "Nova movimentação"}
              </h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Preencha o essencial — patrimônio, série e detalhes extras são opcionais.
              </p>
            </div>
            <button type="button" aria-label="Fechar" className="tw-btn tw-btn-sm" onClick={onClose}>
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <span className="tw-label">Tipo de movimentação</span>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Tipo de movimentação">
                {(
                  [
                    { key: "entrada", label: "Entrada no TI", icon: LogIn },
                    { key: "saida", label: "Saída do TI", icon: LogOut },
                    { key: "transferencia", label: "Transferência", icon: ArrowLeftRight }
                  ] as const
                ).map(({ key, label, icon: Icon }) => {
                  const active = form.movementType === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => switchType(key)}
                      className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                      style={
                        active
                          ? { backgroundColor: "var(--brand-soft)", borderColor: "var(--brand)", color: "var(--brand)" }
                          : { backgroundColor: "var(--bg)", borderColor: "var(--border)", color: "var(--text-muted)" }
                      }
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-5">
              <span className="tw-label">Quando</span>
              <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Quando ocorre">
                <button
                  type="button"
                  aria-pressed={form.timing === "realizada"}
                  onClick={() => setForm((prev) => ({ ...prev, timing: "realizada" }))}
                  className="px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                  style={
                    form.timing === "realizada"
                      ? { backgroundColor: "var(--ok-soft)", borderColor: "var(--ok)", color: "var(--ok)" }
                      : { backgroundColor: "var(--bg)", borderColor: "var(--border)", color: "var(--text-muted)" }
                  }
                >
                  Já realizada
                </button>
                <button
                  type="button"
                  aria-pressed={form.timing === "agendada"}
                  onClick={() => setForm((prev) => ({ ...prev, timing: "agendada", autoNow: false }))}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                  style={
                    form.timing === "agendada"
                      ? { backgroundColor: "var(--brand-soft)", borderColor: "var(--brand)", color: "var(--brand)" }
                      : { backgroundColor: "var(--bg)", borderColor: "var(--border)", color: "var(--text-muted)" }
                  }
                >
                  <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                  Agendar
                </button>
              </div>
            </div>
          </div>

          <MovementFlowFields
            listBaseId={listBaseId}
            form={form}
            setForm={setForm}
            equipments={equipments}
            movements={movements}
            sectors={sectors}
            suggestions={suggestions}
            locationOptions={locationOptions}
            editingMovementId={initial?.editingItem?.id}
            onCreateSector={onCreateSector}
          />

          <MovementTimingFields
            listBaseId={listBaseId}
            isEdit={initial?.mode === "edit"}
            loanDefaultDays={loanDefaultDays}
            form={form}
            setForm={setForm}
          />

          {error && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg text-sm border"
              style={{ backgroundColor: "var(--cin-red-soft)", borderColor: "var(--cin-red)", color: "var(--cin-red)" }}
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
            <button type="button" className="tw-btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="tw-btn tw-btn-primary">
              {saving
                ? "Salvando..."
                : initial?.mode === "edit"
                  ? "Salvar alterações"
                  : form.timing === "agendada"
                    ? "Agendar movimentação"
                    : "Registrar movimentação"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
