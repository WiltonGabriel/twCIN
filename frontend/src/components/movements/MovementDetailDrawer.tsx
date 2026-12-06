import { X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import type {
  AddMovementEventPayload,
  CompleteMovementPayload,
  ConfirmMovementPayload,
  UpdateMovementPayload
} from "../../hooks/sync";
import { apiRequest } from "../../services/api";
import type { MovementEventItem, MovementItem, MovementOutcome, MovementStatus, SuggestionsPayload } from "../../types";
import {
  isMovementClosed,
  isMovementOpen,
  isMovementScheduled,
  MOVEMENT_TYPE_LABELS,
  movementFlowSummary,
  movementStatusLabel,
  movementStatusStyle,
  movementTypeStyle
} from "../../types/labels";
import { isoToLocalDate, isoToLocalTime, localDate, localTime, toIso } from "../../utils/dateInput";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { MovementActionPanel, type MovementActionKind } from "./MovementActionPanel";
import { MovementMetadataGrid } from "./MovementMetadataGrid";
import { MovementTimeline } from "./MovementTimeline";

interface MovementDetailDrawerProps {
  movement: MovementItem | null;
  allMovements: MovementItem[];
  localEvents: MovementEventItem[];
  suggestions: SuggestionsPayload;
  online: boolean;
  onSelectMovement: (m: MovementItem) => void;
  onEdit: (m: MovementItem) => void;
  onForward: (m: MovementItem) => void;
  onUpdate: (m: MovementItem, patch: UpdateMovementPayload) => Promise<void>;
  onConfirm: (m: MovementItem, input: ConfirmMovementPayload) => Promise<void>;
  onComplete: (m: MovementItem, input: CompleteMovementPayload) => Promise<{ followup?: MovementItem }>;
  onAddEvent: (m: MovementItem, input: AddMovementEventPayload) => Promise<void>;
  onPrint: (m: MovementItem) => void;
  onOpenAudit: (m: MovementItem) => void;
  onDelete?: (m: MovementItem) => Promise<void>;
  onClose: () => void;
}

export function MovementDetailDrawer({
  movement,
  allMovements,
  localEvents,
  suggestions,
  online,
  onSelectMovement,
  onEdit,
  onForward,
  onUpdate,
  onConfirm,
  onComplete,
  onAddEvent,
  onPrint,
  onOpenAudit,
  onDelete,
  onClose
}: MovementDetailDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [remoteDetail, setRemoteDetail] = useState<{
    events: MovementEventItem[];
    related: MovementItem[];
  } | null>(null);

  const [actionPanel, setActionPanel] = useState<MovementActionKind>(null);
  const [outcomeChoice, setOutcomeChoice] = useState<MovementOutcome>("devolvido");
  const [actionAutoNow, setActionAutoNow] = useState(true);
  const [actionDate, setActionDate] = useState(() => localDate());
  const [actionTime, setActionTime] = useState(() => localTime());
  const [actionPerson, setActionPerson] = useState("");
  const [actionDest, setActionDest] = useState("");
  const [actionNote, setActionNote] = useState("");
  const [createFollowupAfterForward, setCreateFollowupAfterForward] = useState(true);

  const [quickNote, setQuickNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (movement && !d.open) d.showModal();
    else if (!movement && d.open) d.close();
  }, [movement]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const handleClose = () => {
      d.returnValue = "";
      onClose();
    };
    d.addEventListener("close", handleClose);
    return () => d.removeEventListener("close", handleClose);
  }, [onClose]);

  useEffect(() => {
    setActionPanel(null);
    setQuickNote("");
    setError(null);
    setRemoteDetail(null);

    if (!movement || movement.id <= 0 || !online) return;
    let cancelled = false;
    apiRequest<{ item: MovementItem; events: MovementEventItem[]; related_movements: MovementItem[] }>(
      `/api/movements/${movement.id}`
    )
      .then((res) => {
        if (!cancelled) {
          setRemoteDetail({ events: res.events, related: res.related_movements });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [movement?.id, movement?.version, online]);

  const events = useMemo(() => {
    const list = remoteDetail?.events ?? localEvents;
    return [...list].sort((a, b) => b.event_at.localeCompare(a.event_at) || b.id - a.id);
  }, [remoteDetail, localEvents]);

  const relatedMovements = useMemo(() => {
    if (remoteDetail?.related) return remoteDetail.related;
    if (!movement) return [];
    return allMovements
      .filter((other) => {
        if (other.client_uuid === movement.client_uuid) return false;
        if (movement.parent_movement_id && other.id === movement.parent_movement_id) return true;
        if (other.parent_movement_id && other.parent_movement_id === movement.id) return true;
        if (movement.equipment_id && other.equipment_id === movement.equipment_id) return true;
        if (movement.patrimony.trim() && other.patrimony.trim().toLowerCase() === movement.patrimony.trim().toLowerCase()) {
          return true;
        }
        return false;
      })
      .slice(0, 10);
  }, [remoteDetail, movement, allMovements]);

  const openConfirmPanel = () => {
    if (!movement) return;
    const now = new Date();
    setError(null);
    setActionAutoNow(true);
    setActionDate(localDate(now));
    setActionTime(localTime(now));
    setActionPerson(movement.contact_person || "");
    setActionNote("");
    setActionPanel("confirm");
  };

  const openReschedulePanel = () => {
    if (!movement) return;
    const base = movement.scheduled_at || movement.out_at;
    setError(null);
    setActionAutoNow(false);
    setActionDate(isoToLocalDate(base) || localDate());
    setActionTime(isoToLocalTime(base) || "09:00");
    setActionNote("");
    setActionPanel("reschedule");
  };

  const openCompletePanel = (outcome: MovementOutcome) => {
    if (!movement) return;
    const now = new Date();
    setError(null);
    setOutcomeChoice(outcome);
    setActionAutoNow(true);
    setActionDate(localDate(now));
    setActionTime(localTime(now));
    setActionPerson(outcome === "devolvido" ? movement.contact_person || "" : "");
    setActionDest(
      outcome === "devolvido"
        ? movement.movement_type === "entrada"
          ? movement.origin_name
          : "Setor de TI"
        : ""
    );
    setActionNote("");
    setCreateFollowupAfterForward(outcome === "encaminhado");
    setActionPanel("complete");
  };

  const handleStageChange = async (nextStage: MovementStatus) => {
    if (!movement || nextStage === movement.status) return;
    setBusy(true);
    setError(null);
    try {
      await onAddEvent(movement, { status: nextStage });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar etapa.");
    } finally {
      setBusy(false);
    }
  };

  const handleQuickNoteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!movement || !quickNote.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onAddEvent(movement, { note: quickNote.trim() });
      setQuickNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao registrar atualização.");
    } finally {
      setBusy(false);
    }
  };

  const handleActionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!movement) return;
    let chosenIso: string | undefined;
    if (!actionAutoNow) {
      const parsed = toIso(actionDate, actionTime);
      if (!parsed) {
        setError("Data ou hora inválida.");
        return;
      }
      chosenIso = parsed;
    }

    setBusy(true);
    setError(null);
    try {
      if (actionPanel === "confirm") {
        await onConfirm(movement, {
          occurred_at: chosenIso,
          contact_person: actionPerson.trim() || undefined,
          note: actionNote.trim() || undefined
        });
        setActionPanel(null);
      } else if (actionPanel === "reschedule") {
        if (!chosenIso) {
          setError("Informe a nova data prevista.");
          setBusy(false);
          return;
        }
        await onUpdate(movement, {
          scheduled_at: chosenIso,
          out_at: chosenIso,
          event_note: actionNote.trim() || undefined
        });
        setActionPanel(null);
      } else if (actionPanel === "complete") {
        await onComplete(movement, {
          outcome: outcomeChoice,
          completed_at: chosenIso,
          return_person: actionPerson.trim() || undefined,
          return_destination: actionDest.trim() || undefined,
          note: actionNote.trim() || undefined,
          cancel_reason: outcomeChoice === "cancelado" ? actionNote.trim() || undefined : undefined
        });
        setActionPanel(null);
        if (outcomeChoice === "encaminhado" && createFollowupAfterForward) {
          onForward(movement);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao executar ação.");
    } finally {
      setBusy(false);
    }
  };

  const scheduled = movement ? isMovementScheduled(movement) : false;
  const open = movement ? isMovementOpen(movement) : false;
  const closed = movement ? isMovementClosed(movement) : false;

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} className="tw-drawer p-0 shadow-2xl">
      {movement && (
        <>
          <div className="px-5 py-4 border-b flex items-start justify-between gap-3 shrink-0" style={{ borderColor: "var(--border)" }}>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded border" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}>
                  {movement.document_code}
                </span>
                <span className="tw-badge" style={movementTypeStyle(movement.movement_type)}>
                  {MOVEMENT_TYPE_LABELS[movement.movement_type]}
                </span>
                <span className="tw-badge" style={movementStatusStyle(movement)}>
                  {movementStatusLabel(movement)}
                </span>
                {movement._pendingSync && (
                  <span className="tw-badge" style={{ backgroundColor: "var(--warn-soft)", color: "var(--warn)" }}>
                    Aguardando sync
                  </span>
                )}
              </div>
              <h2 id={titleId} className="text-base font-bold leading-snug">
                {movement.equipment_name}
              </h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {movementFlowSummary(movement)}
              </p>
            </div>
            <button type="button" aria-label="Fechar detalhes" className="tw-btn tw-btn-sm shrink-0" onClick={onClose}>
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {error && (
              <div role="alert" className="px-3 py-2 rounded-lg text-sm border" style={{ backgroundColor: "var(--cin-red-soft)", borderColor: "var(--cin-red)", color: "var(--cin-red)" }}>
                {error}
              </div>
            )}

            <MovementActionPanel
              movement={movement}
              scheduled={scheduled}
              open={open}
              busy={busy}
              online={online}
              suggestions={suggestions}
              actionPanel={actionPanel}
              outcomeChoice={outcomeChoice}
              actionAutoNow={actionAutoNow}
              actionDate={actionDate}
              actionTime={actionTime}
              actionPerson={actionPerson}
              actionDest={actionDest}
              actionNote={actionNote}
              createFollowupAfterForward={createFollowupAfterForward}
              setActionPanel={setActionPanel}
              setActionAutoNow={setActionAutoNow}
              setActionDate={setActionDate}
              setActionTime={setActionTime}
              setActionPerson={setActionPerson}
              setActionDest={setActionDest}
              setActionNote={setActionNote}
              setCreateFollowupAfterForward={setCreateFollowupAfterForward}
              onOpenConfirm={openConfirmPanel}
              onOpenReschedule={openReschedulePanel}
              onOpenComplete={openCompletePanel}
              onStageChange={(st) => void handleStageChange(st)}
              onSubmitAction={(e) => void handleActionSubmit(e)}
              onEdit={onEdit}
              onPrint={onPrint}
              onOpenAudit={onOpenAudit}
              onRequestDelete={
                onDelete
                  ? () => {
                      setDeleteError(null);
                      setConfirmDeleteOpen(true);
                    }
                  : undefined
              }
            />

            <MovementMetadataGrid movement={movement} scheduled={scheduled} closed={closed} />

            <MovementTimeline
              noteInputId={`${titleId}-note`}
              quickNote={quickNote}
              setQuickNote={setQuickNote}
              busy={busy}
              events={events}
              relatedMovements={relatedMovements}
              onQuickNoteSubmit={(e) => void handleQuickNoteSubmit(e)}
              onSelectMovement={onSelectMovement}
            />
          </div>
        </>
      )}
      {movement && onDelete && (
        <ConfirmDialog
          open={confirmDeleteOpen}
          title={`Excluir ${movement.document_code}?`}
          description={`A movimentação de "${movement.equipment_name}" e sua linha do tempo serão excluídas definitivamente. Se havia equipamento vinculado em atendimento ou empréstimo, ele voltará a ficar disponível.`}
          confirmLabel="Excluir movimentação"
          busy={busy}
          error={deleteError}
          onConfirm={async () => {
            setBusy(true);
            setDeleteError(null);
            try {
              await onDelete(movement);
              setConfirmDeleteOpen(false);
            } catch (err) {
              setDeleteError(err instanceof Error ? err.message : "Erro ao excluir movimentação.");
            } finally {
              setBusy(false);
            }
          }}
          onCancel={() => {
            if (!busy) setConfirmDeleteOpen(false);
          }}
        />
      )}
    </dialog>
  );
}
