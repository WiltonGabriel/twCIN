import { Plus } from "lucide-react";
import type { MovementItem } from "../../types";
import type { CalendarEvent } from "../../utils/calendar";
import { CalendarEventCard } from "./CalendarEventCard";
import { formatDateHeading } from "./calendarStyles";

interface CalendarWeekAgendaProps {
  weekDates: string[];
  eventsByDate: Map<string, CalendarEvent[]>;
  overduePlanned: CalendarEvent[];
  todayKey: string;
  onSelectMovement: (m: MovementItem) => void;
  onScheduleForDate: (dateKey: string) => void;
}

export function CalendarWeekAgenda({
  weekDates,
  eventsByDate,
  overduePlanned,
  todayKey,
  onSelectMovement,
  onScheduleForDate
}: CalendarWeekAgendaProps) {
  return (
    <div className="space-y-4">
      {overduePlanned.length > 0 && (
        <section className="tw-card p-4 space-y-2.5" style={{ borderColor: "var(--cin-red)" }}>
          <h3 className="text-sm font-semibold" style={{ color: "var(--cin-red)" }}>
            Compromissos e devoluções em atraso ({overduePlanned.length})
          </h3>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {overduePlanned.map((ev) => (
              <CalendarEventCard key={ev.id} event={ev} onSelectMovement={onSelectMovement} />
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {weekDates.map((dk) => {
          const dayEvents = eventsByDate.get(dk) ?? [];
          const isToday = dk === todayKey;
          return (
            <section
              key={dk}
              className="tw-card p-3.5 space-y-2.5"
              style={isToday ? { borderColor: "var(--brand)" } : undefined}
            >
              <div className="flex items-center justify-between gap-2 border-b pb-2" style={{ borderColor: "var(--border)" }}>
                <h3 className="text-xs font-bold capitalize">
                  {isToday ? `Hoje · ${formatDateHeading(dk)}` : formatDateHeading(dk)}
                </h3>
                <button type="button" className="tw-btn tw-btn-sm" onClick={() => onScheduleForDate(dk)}>
                  <Plus className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
              {dayEvents.length === 0 ? (
                <p className="text-xs py-2" style={{ color: "var(--text-muted)" }}>
                  Sem eventos.
                </p>
              ) : (
                <ul className="space-y-2">
                  {dayEvents.map((ev) => (
                    <CalendarEventCard key={ev.id} event={ev} onSelectMovement={onSelectMovement} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
