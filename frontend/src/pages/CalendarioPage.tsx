import { Calendar, ChevronLeft, ChevronRight, List, Plus, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { CalendarMonthGrid } from "../components/calendar/CalendarMonthGrid";
import { formatDateHeading } from "../components/calendar/calendarStyles";
import { CalendarWeekAgenda } from "../components/calendar/CalendarWeekAgenda";
import type { MovementItem, MovementType } from "../types";
import {
  buildCalendarEvents,
  buildMonthGrid,
  filterCalendarEvents,
  getWeekDates,
  type CalendarEvent
} from "../utils/calendar";
import { localDate } from "../utils/dateInput";

interface CalendarioPageProps {
  movements: MovementItem[];
  onSelectMovement: (m: MovementItem) => void;
  onScheduleForDate: (dateKey: string) => void;
  onPrintAgenda?: (payload: { periodLabel: string; events: CalendarEvent[] }) => void;
}

export function CalendarioPage({
  movements,
  onSelectMovement,
  onScheduleForDate,
  onPrintAgenda
}: CalendarioPageProps) {
  const todayKey = localDate();
  const [view, setView] = useState<"mensal" | "agenda">("mensal");
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [cursorMonth, setCursorMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [scope, setScope] = useState<"todos" | "agendados" | "realizados" | "devolucoes">("todos");
  const [movementType, setMovementType] = useState<"all" | MovementType>("all");

  const allEvents = useMemo(() => buildCalendarEvents(movements), [movements]);
  const filteredEvents = useMemo(
    () => filterCalendarEvents(allEvents, { scope, movementType }),
    [allEvents, scope, movementType]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of filteredEvents) {
      const list = map.get(ev.dateKey);
      if (list) list.push(ev);
      else map.set(ev.dateKey, [ev]);
    }
    return map;
  }, [filteredEvents]);

  const monthCells = useMemo(
    () => buildMonthGrid(cursorMonth.year, cursorMonth.month),
    [cursorMonth.year, cursorMonth.month]
  );

  const monthTitle = useMemo(() => {
    const d = new Date(cursorMonth.year, cursorMonth.month, 1);
    return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  }, [cursorMonth]);

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const overduePlanned = useMemo(() => filteredEvents.filter((ev) => ev.isOverdue), [filteredEvents]);

  const periodEvents = useMemo(() => {
    const visibleDateKeys = new Set(
      view === "mensal"
        ? monthCells.filter((c) => c.inMonth).map((c) => c.dateKey)
        : weekDates
    );
    return filteredEvents.filter((ev) => visibleDateKeys.has(ev.dateKey));
  }, [filteredEvents, monthCells, view, weekDates]);

  const periodLabel = view === "mensal" ? monthTitle : `Semana de ${formatDateHeading(weekDates[0])}`;

  const shiftPeriod = (delta: number) => {
    if (view === "mensal") {
      const d = new Date(cursorMonth.year, cursorMonth.month + delta, 1);
      setCursorMonth({ year: d.getFullYear(), month: d.getMonth() });
      return;
    }
    const [y, m, d] = selectedDate.split("-").map(Number);
    const next = new Date(y, (m || 1) - 1, (d || 1) + delta * 7);
    setSelectedDate(localDate(next));
    setCursorMonth({ year: next.getFullYear(), month: next.getMonth() });
  };

  const goToday = () => {
    const now = new Date();
    setSelectedDate(localDate(now));
    setCursorMonth({ year: now.getFullYear(), month: now.getMonth() });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Calendário operacional</h1>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Movimentações realizadas (borda sólida) e agendamentos / devoluções previstas (borda tracejada)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Modo do calendário"
            className="flex gap-1 p-1 rounded-lg border"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "mensal"}
              onClick={() => setView("mensal")}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold cursor-pointer"
              style={view === "mensal" ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" } : { color: "var(--text-muted)" }}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Mensal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "agenda"}
              onClick={() => setView("agenda")}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold cursor-pointer"
              style={view === "agenda" ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" } : { color: "var(--text-muted)" }}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" /> Semana
            </button>
          </div>

          {onPrintAgenda && (
            <button
              type="button"
              className="tw-btn"
              onClick={() => onPrintAgenda({ periodLabel, events: periodEvents })}
            >
              <Printer className="w-4 h-4" aria-hidden="true" /> Gerar PDF
            </button>
          )}
          <button type="button" className="tw-btn tw-btn-primary" onClick={() => onScheduleForDate(selectedDate)}>
            <Plus className="w-4 h-4" aria-hidden="true" /> Agendar
          </button>
        </div>
      </div>

      <section className="tw-card p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Período anterior" className="tw-btn tw-btn-sm" onClick={() => shiftPeriod(-1)}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" className="tw-btn tw-btn-sm" onClick={goToday}>
            Hoje
          </button>
          <button type="button" aria-label="Próximo período" className="tw-btn tw-btn-sm" onClick={() => shiftPeriod(1)}>
            <ChevronRight className="w-4 h-4" />
          </button>
          <h2 className="text-sm font-bold capitalize ml-2">
            {view === "mensal" ? monthTitle : `Semana de ${formatDateHeading(weekDates[0])}`}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar eventos">
            {(
              [
                ["todos", "Todos"],
                ["agendados", "Agendados"],
                ["realizados", "Realizados"],
                ["devolucoes", "Devoluções"]
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={scope === k}
                onClick={() => setScope(k)}
                className="px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer"
                style={
                  scope === k
                    ? { backgroundColor: "var(--brand-soft)", borderColor: "var(--brand)", color: "var(--brand)" }
                    : { borderColor: "var(--border)", color: "var(--text-muted)" }
                }
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filtrar por tipo de movimentação"
            value={movementType}
            onChange={(e) => setMovementType(e.target.value as "all" | MovementType)}
            className="tw-input sm:w-40"
          >
            <option value="all">Todos os tipos</option>
            <option value="entrada">Entradas</option>
            <option value="saida">Saídas</option>
            <option value="transferencia">Transferências</option>
          </select>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3 text-[11px]" style={{ color: "var(--text-muted)" }}>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded border border-dashed" style={{ borderColor: "var(--brand)", backgroundColor: "var(--surface-alt)" }} />
          Agendado (previsto)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded border border-dashed" style={{ borderColor: "var(--warn)", backgroundColor: "var(--warn-soft)" }} />
          Devolução prevista
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded" style={{ backgroundColor: "var(--warn-soft)" }} />
          Entrada realizada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded" style={{ backgroundColor: "var(--brand-soft)" }} />
          Saída realizada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded" style={{ backgroundColor: "var(--ok-soft)" }} />
          Concluído / Devolvido
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded border" style={{ borderColor: "var(--cin-red)", backgroundColor: "var(--cin-red-soft)" }} />
          Atrasado
        </span>
      </div>

      {view === "mensal" ? (
        <CalendarMonthGrid
          monthCells={monthCells}
          eventsByDate={eventsByDate}
          todayKey={todayKey}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onSelectMovement={onSelectMovement}
          onScheduleForDate={onScheduleForDate}
        />
      ) : (
        <CalendarWeekAgenda
          weekDates={weekDates}
          eventsByDate={eventsByDate}
          overduePlanned={overduePlanned}
          todayKey={todayKey}
          onSelectMovement={onSelectMovement}
          onScheduleForDate={onScheduleForDate}
        />
      )}
    </div>
  );
}
