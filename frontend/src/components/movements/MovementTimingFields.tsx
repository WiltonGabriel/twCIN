import { addDays } from "../../utils/dateInput";
import type { MovementFormState } from "./formState";

interface MovementTimingFieldsProps {
  listBaseId: string;
  isEdit: boolean;
  loanDefaultDays: number;
  form: MovementFormState;
  setForm: React.Dispatch<React.SetStateAction<MovementFormState>>;
}

export function MovementTimingFields({
  listBaseId,
  isEdit,
  loanDefaultDays,
  form,
  setForm
}: MovementTimingFieldsProps) {
  return (
    <>
      <div
        className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg border"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="tw-label mb-0">
              {form.timing === "agendada" ? "Data e hora prevista" : "Data e hora"}
            </span>
            {form.timing === "realizada" && !isEdit && (
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.autoNow}
                  onChange={(e) => setForm((prev) => ({ ...prev, autoNow: e.target.checked }))}
                />
                <span>Agora</span>
              </label>
            )}
          </div>
          {form.timing === "realizada" && form.autoNow && !isEdit ? (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Registrará com a data e hora atuais.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                aria-label="Data"
                required
                value={form.date}
                onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
                className="tw-input"
              />
              <input
                type="time"
                aria-label="Hora"
                required
                value={form.time}
                onChange={(e) => setForm((prev) => ({ ...prev, time: e.target.value }))}
                className="tw-input"
              />
            </div>
          )}
        </div>

        {((form.movementType === "saida" && !form.isPermanent) || form.movementType === "entrada") && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`${listBaseId}-due`} className="tw-label mb-0">
                {form.movementType === "entrada" ? "Previsão de retorno/entrega (opcional)" : "Previsão de devolução"}
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.hasDue}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      hasDue: e.target.checked,
                      dueDate: prev.dueDate || addDays(loanDefaultDays > 0 ? loanDefaultDays : 7)
                    }))
                  }
                />
                <span>Definir</span>
              </label>
            </div>
            {form.hasDue ? (
              <input
                id={`${listBaseId}-due`}
                type="date"
                value={form.dueDate}
                min={form.date}
                onChange={(e) => setForm((prev) => ({ ...prev, dueDate: e.target.value }))}
                className="tw-input"
              />
            ) : (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Sem data prevista definida.
              </p>
            )}
          </div>
        )}
      </div>

      <div>
        <label htmlFor={`${listBaseId}-notes`} className="tw-label">Observações (opcional)</label>
        <textarea
          id={`${listBaseId}-notes`}
          value={form.notes}
          onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
          placeholder="Detalhes adicionais, acessórios que acompanham, estado físico..."
          className="tw-textarea"
        />
      </div>
    </>
  );
}
