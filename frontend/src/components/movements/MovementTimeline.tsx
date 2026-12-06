import { ArrowRight, Link2, MessageSquarePlus } from "lucide-react";
import type { FormEvent } from "react";
import type { MovementEventItem, MovementItem } from "../../types";
import { formatDateTime, movementFlowSummary, movementStatusLabel } from "../../types/labels";

interface MovementTimelineProps {
  noteInputId: string;
  quickNote: string;
  setQuickNote: (v: string) => void;
  busy: boolean;
  events: MovementEventItem[];
  relatedMovements: MovementItem[];
  onQuickNoteSubmit: (e: FormEvent) => void;
  onSelectMovement: (m: MovementItem) => void;
}

export function MovementTimeline({
  noteInputId,
  quickNote,
  setQuickNote,
  busy,
  events,
  relatedMovements,
  onQuickNoteSubmit,
  onSelectMovement
}: MovementTimelineProps) {
  return (
    <>
      <form onSubmit={onQuickNoteSubmit} className="space-y-2">
        <label htmlFor={noteInputId} className="tw-label flex items-center gap-1.5">
          <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
          Registrar andamento / providência
        </label>
        <div className="flex gap-2">
          <input
            id={noteInputId}
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            placeholder="Ex.: Testado memória, aguardando fonte nova..."
            className="tw-input"
          />
          <button type="submit" disabled={busy || !quickNote.trim()} className="tw-btn shrink-0">
            Adicionar
          </button>
        </div>
      </form>

      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          Trajetória e atualizações ({events.length})
        </h3>
        {events.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Sem eventos detalhados registrados.
          </p>
        ) : (
          <ol className="space-y-2.5 border-l-2 pl-4 ml-1.5" style={{ borderColor: "var(--border)" }}>
            {events.map((ev) => (
              <li key={ev.id} className="relative text-xs">
                <span
                  className="w-2 h-2 rounded-full absolute -left-[21px] top-1.5"
                  style={{ backgroundColor: "var(--brand)" }}
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm">{ev.title}</strong>
                  <span className="tw-tabular" style={{ color: "var(--text-muted)" }}>
                    {formatDateTime(ev.event_at)}
                  </span>
                </div>
                {ev.note && <p className="mt-0.5 whitespace-pre-line">{ev.note}</p>}
                <span className="block mt-0.5" style={{ color: "var(--text-muted)" }}>
                  por {ev.actor_name || "TI"}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {relatedMovements.length > 0 && (
        <section className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
          <h3 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            Movimentações relacionadas ({relatedMovements.length})
          </h3>
          <ul className="space-y-1.5">
            {relatedMovements.map((rel) => (
              <li key={rel.client_uuid}>
                <button
                  type="button"
                  onClick={() => onSelectMovement(rel)}
                  className="w-full text-left tw-card px-3 py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                  style={{ backgroundColor: "var(--bg)" }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <span className="font-mono" style={{ color: "var(--text-muted)" }}>{rel.document_code}</span>
                      <span className="truncate">{rel.reason || movementFlowSummary(rel)}</span>
                    </div>
                    <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {formatDateTime(rel.out_at)} · {movementStatusLabel(rel)}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
