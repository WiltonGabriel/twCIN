import {
  CalendarClock,
  Check,
  CheckCircle2,
  History,
  Pencil,
  Printer,
  Send,
  Trash2,
  Undo2,
  XCircle
} from "lucide-react";
import { useId, type FormEvent } from "react";
import type { MovementItem, MovementOutcome, MovementStatus, SuggestionsPayload } from "../../types";
import { ENTRY_STAGE_STATUSES, MOVEMENT_STATUS_LABELS } from "../../types/labels";

export type MovementActionKind = null | "confirm" | "reschedule" | "complete";

interface MovementActionPanelProps {
  movement: MovementItem;
  scheduled: boolean;
  open: boolean;
  busy: boolean;
  online: boolean;
  suggestions: SuggestionsPayload;
  actionPanel: MovementActionKind;
  outcomeChoice: MovementOutcome;
  actionAutoNow: boolean;
  actionDate: string;
  actionTime: string;
  actionPerson: string;
  actionDest: string;
  actionNote: string;
  createFollowupAfterForward: boolean;
  setActionPanel: (panel: MovementActionKind) => void;
  setActionAutoNow: (v: boolean) => void;
  setActionDate: (v: string) => void;
  setActionTime: (v: string) => void;
  setActionPerson: (v: string) => void;
  setActionDest: (v: string) => void;
  setActionNote: (v: string) => void;
  setCreateFollowupAfterForward: (v: boolean) => void;
  onOpenConfirm: () => void;
  onOpenReschedule: () => void;
  onOpenComplete: (outcome: MovementOutcome) => void;
  onStageChange: (stage: MovementStatus) => void;
  onSubmitAction: (e: FormEvent) => void;
  onEdit: (m: MovementItem) => void;
  onPrint: (m: MovementItem) => void;
  onOpenAudit: (m: MovementItem) => void;
  onRequestDelete?: (m: MovementItem) => void;
}

export function MovementActionPanel(props: MovementActionPanelProps) {
  const {
    movement,
    scheduled,
    open,
    busy,
    online,
    suggestions,
    actionPanel,
    outcomeChoice,
    actionAutoNow,
    actionDate,
    actionTime,
    actionPerson,
    actionDest,
    actionNote,
    createFollowupAfterForward
  } = props;
  const peopleListId = useId();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {scheduled && (
          <>
            <button type="button" disabled={busy} className="tw-btn tw-btn-sm tw-btn-ok" onClick={props.onOpenConfirm}>
              <Check className="w-3.5 h-3.5" aria-hidden="true" /> Confirmar realização
            </button>
            <button type="button" disabled={busy} className="tw-btn tw-btn-sm" onClick={props.onOpenReschedule}>
              <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" /> Reagendar
            </button>
            <button
              type="button"
              disabled={busy}
              className="tw-btn tw-btn-sm tw-btn-danger"
              onClick={() => props.onOpenComplete("cancelado")}
            >
              <XCircle className="w-3.5 h-3.5" aria-hidden="true" /> Cancelar
            </button>
          </>
        )}

        {open && movement.movement_type === "entrada" && (
          <>
            <button
              type="button"
              disabled={busy}
              className="tw-btn tw-btn-sm tw-btn-ok"
              onClick={() => props.onOpenComplete("devolvido")}
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" /> Devolver ao setor
            </button>
            <button
              type="button"
              disabled={busy}
              className="tw-btn tw-btn-sm"
              onClick={() => props.onOpenComplete("encaminhado")}
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" /> Encaminhar
            </button>
            <button
              type="button"
              disabled={busy}
              className="tw-btn tw-btn-sm"
              onClick={() => props.onOpenComplete("concluido")}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Concluir no TI
            </button>
          </>
        )}

        {open && movement.movement_type === "saida" && (
          <>
            <button
              type="button"
              disabled={busy}
              className="tw-btn tw-btn-sm tw-btn-ok"
              onClick={() => props.onOpenComplete("devolvido")}
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" /> Registrar devolução
            </button>
            <button
              type="button"
              disabled={busy}
              className="tw-btn tw-btn-sm"
              onClick={() => props.onOpenComplete("encaminhado")}
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" /> Encaminhar
            </button>
            <button
              type="button"
              disabled={busy}
              className="tw-btn tw-btn-sm"
              onClick={() => props.onOpenComplete("concluido")}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Encerrar
            </button>
          </>
        )}

        {open && movement.movement_type === "transferencia" && (
          <button
            type="button"
            disabled={busy}
            className="tw-btn tw-btn-sm tw-btn-ok"
            onClick={() => props.onOpenComplete("concluido")}
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Concluir transferência
          </button>
        )}

        <button type="button" className="tw-btn tw-btn-sm" onClick={() => props.onEdit(movement)}>
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Editar
        </button>
        <button type="button" className="tw-btn tw-btn-sm" onClick={() => props.onPrint(movement)}>
          <Printer className="w-3.5 h-3.5" aria-hidden="true" /> PDF
        </button>
        {movement.id > 0 && (
          <button type="button" className="tw-btn tw-btn-sm" onClick={() => props.onOpenAudit(movement)}>
            <History className="w-3.5 h-3.5" aria-hidden="true" /> Auditoria
          </button>
        )}
        {props.onRequestDelete && (
          <button
            type="button"
            disabled={busy || !online || movement.id <= 0}
            className="tw-btn tw-btn-sm tw-btn-danger"
            onClick={() => props.onRequestDelete?.(movement)}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Excluir
          </button>
        )}
      </div>

      {open && movement.movement_type === "entrada" && (
        <div
          className="p-3 rounded-lg border space-y-2"
          style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
            Etapa no TI
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ENTRY_STAGE_STATUSES.map((st) => {
              const active = movement.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={busy}
                  onClick={() => props.onStageChange(st)}
                  className="px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: "var(--brand)", borderColor: "var(--brand)", color: "var(--brand-fg)" }
                      : { backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }
                  }
                >
                  {MOVEMENT_STATUS_LABELS[st]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {actionPanel && (
        <form
          onSubmit={props.onSubmitAction}
          className="p-3.5 rounded-lg border space-y-3"
          style={{ backgroundColor: "var(--surface-alt)", borderColor: "var(--border)" }}
        >
          <div className="flex items-center justify-between">
            <strong className="text-xs uppercase tracking-wide">
              {actionPanel === "confirm"
                ? "Confirmar realização"
                : actionPanel === "reschedule"
                  ? "Reagendar movimentação"
                  : outcomeChoice === "devolvido"
                    ? "Registrar devolução"
                    : outcomeChoice === "encaminhado"
                      ? "Encaminhar item"
                      : outcomeChoice === "cancelado"
                        ? "Cancelar movimentação"
                        : "Concluir atendimento"}
            </strong>
            <button type="button" className="text-xs underline cursor-pointer" onClick={() => props.setActionPanel(null)}>
              Fechar
            </button>
          </div>

          {actionPanel !== "reschedule" && (
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={actionAutoNow}
                onChange={(e) => props.setActionAutoNow(e.target.checked)}
              />
              <span>Usar data e hora atuais</span>
            </label>
          )}

          {(!actionAutoNow || actionPanel === "reschedule") && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={actionDate}
                onChange={(e) => props.setActionDate(e.target.value)}
                className="tw-input"
              />
              <input
                type="time"
                required
                value={actionTime}
                onChange={(e) => props.setActionTime(e.target.value)}
                className="tw-input"
              />
            </div>
          )}

          {(actionPanel === "confirm" || (actionPanel === "complete" && outcomeChoice !== "cancelado")) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="tw-label">
                  {actionPanel === "confirm" ? "Entregue / recebido por" : "Recebido por (pessoa)"}
                </label>
                <input
                  list={peopleListId}
                  value={actionPerson}
                  onChange={(e) => props.setActionPerson(e.target.value)}
                  placeholder="Nome (opcional)"
                  className="tw-input"
                />
                <datalist id={peopleListId}>
                  {suggestions.people.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
              {actionPanel === "complete" && (
                <div>
                  <label className="tw-label">
                    {outcomeChoice === "encaminhado" ? "Encaminhado para" : "Destino da devolução"}
                  </label>
                  <input
                    value={actionDest}
                    onChange={(e) => props.setActionDest(e.target.value)}
                    placeholder="Setor ou local"
                    className="tw-input"
                  />
                </div>
              )}
            </div>
          )}

          {actionPanel === "complete" && outcomeChoice === "encaminhado" && (
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={createFollowupAfterForward}
                onChange={(e) => props.setCreateFollowupAfterForward(e.target.checked)}
              />
              <span>Abrir nova movimentação vinculada logo em seguida</span>
            </label>
          )}

          <div>
            <label className="tw-label">
              {outcomeChoice === "cancelado" && actionPanel === "complete"
                ? "Motivo do cancelamento"
                : "Observação / o que foi feito"}
            </label>
            <input
              value={actionNote}
              onChange={(e) => props.setActionNote(e.target.value)}
              placeholder="Ex.: Limpeza interna feita, testado em bancada..."
              className="tw-input"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" className="tw-btn tw-btn-sm" onClick={() => props.setActionPanel(null)}>
              Cancelar
            </button>
            <button type="submit" disabled={busy} className="tw-btn tw-btn-sm tw-btn-primary">
              {busy ? "Salvando..." : "Confirmar"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
