import type { MovementItem } from "../../types";
import { formatTime, movementFlowSummary, movementStatusLabel } from "../../types/labels";
import type { CalendarEvent } from "../../utils/calendar";
import { eventChipStyle, eventKindLabel } from "./calendarStyles";

interface CalendarEventCardProps {
  event: CalendarEvent;
  onSelectMovement: (m: MovementItem) => void;
}

export function CalendarEventCard({ event: ev, onSelectMovement }: CalendarEventCardProps) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelectMovement(ev.movement)}
        className="w-full text-left tw-card px-3 py-2.5 space-y-1 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
        style={{
          backgroundColor: "var(--bg)",
          borderStyle: ev.isPlanned ? "dashed" : "solid",
          borderColor: ev.isOverdue ? "var(--cin-red)" : undefined
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="tw-badge" style={eventChipStyle(ev)}>
            {eventKindLabel(ev)}
          </span>
          <span className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
            {ev.movement.document_code} · {formatTime(ev.iso) || "-"}
          </span>
        </div>
        <div className="text-sm font-semibold truncate">{ev.movement.equipment_name}</div>
        <div className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
          {movementFlowSummary(ev.movement)}
          {ev.movement.reason ? ` · ${ev.movement.reason}` : ""}
        </div>
        <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          Situação: {movementStatusLabel(ev.movement)}
        </div>
      </button>
    </li>
  );
}
