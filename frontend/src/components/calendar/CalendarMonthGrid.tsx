import { Plus } from "lucide-react";
import type { MovementItem } from "../../types";
import type { CalendarEvent, MonthCell } from "../../utils/calendar";
import { CalendarEventCard } from "./CalendarEventCard";
import { eventChipStyle, eventKindLabel, formatDateHeading, WEEKDAYS } from "./calendarStyles";

interface CalendarMonthGridProps {
  monthCells: MonthCell[];
  eventsByDate: Map<string, CalendarEvent[]>;
  todayKey: string;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  onSelectMovement: (m: MovementItem) => void;
  onScheduleForDate: (dateKey: string) => void;
}

export function CalendarMonthGrid({
  monthCells,
  eventsByDate,
  todayKey,
  selectedDate,
  onSelectDate,
  onSelectMovement,
  onScheduleForDate
}: CalendarMonthGridProps) {
  const selectedDayEvents = eventsByDate.get(selectedDate) ?? [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <section className="xl:col-span-8 tw-card overflow-hidden">
        <div
          className="grid grid-cols-7 border-b text-center text-[11px] font-semibold uppercase py-2"
          style={{ borderColor: "var(--border)", color: "var(--text-muted)", backgroundColor: "var(--surface-alt)" }}
        >
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {monthCells.map((cell) => {
            const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedDate;

            return (
              <div
                key={cell.dateKey}
                onClick={() => onSelectDate(cell.dateKey)}
                className="min-h-[86px] sm:min-h-[104px] p-1.5 border-b border-r flex flex-col gap-1 cursor-pointer transition-colors"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: isSelected
                    ? "var(--brand-soft)"
                    : !cell.inMonth
                      ? "var(--surface-alt)"
                      : "var(--surface)"
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="tw-tabular text-xs font-semibold w-6 h-6 rounded-full flex items-center justify-center"
                    style={
                      isToday
                        ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" }
                        : !cell.inMonth
                          ? { color: "var(--text-muted)" }
                          : undefined
                    }
                  >
                    {cell.day}
                  </span>
                  {dayEvents.length > 0 && (
                    <span className="text-[10px] font-mono sm:hidden" style={{ color: "var(--text-muted)" }}>
                      {dayEvents.length}
                    </span>
                  )}
                </div>

                <div className="space-y-0.5 overflow-hidden">
                  {dayEvents.slice(0, 3).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectDate(cell.dateKey);
                        onSelectMovement(ev.movement);
                      }}
                      title={`${eventKindLabel(ev)}: ${ev.movement.equipment_name}`}
                      className="w-full text-left px-1.5 py-0.5 rounded text-[10px] font-medium truncate cursor-pointer block"
                      style={eventChipStyle(ev)}
                    >
                      {ev.movement.equipment_name}
                    </button>
                  ))}
                  {dayEvents.length > 3 && (
                    <div className="text-[10px] font-semibold px-1" style={{ color: "var(--text-muted)" }}>
                      +{dayEvents.length - 3} mais
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <aside className="xl:col-span-4 tw-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--border)" }}>
          <div>
            <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
              Dia selecionado
            </div>
            <h3 className="text-sm font-bold capitalize">{formatDateHeading(selectedDate)}</h3>
          </div>
          <button type="button" className="tw-btn tw-btn-sm tw-btn-primary" onClick={() => onScheduleForDate(selectedDate)}>
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Agendar
          </button>
        </div>

        {selectedDayEvents.length === 0 ? (
          <p className="text-sm py-4 text-center" style={{ color: "var(--text-muted)" }}>
            Nenhuma movimentação ou compromisso nesta data.
          </p>
        ) : (
          <ul className="space-y-2">
            {selectedDayEvents.map((ev) => (
              <CalendarEventCard key={ev.id} event={ev} onSelectMovement={onSelectMovement} />
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
