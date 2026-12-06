import { ArrowRight, Check, LogIn, LogOut, Plus, Search, Wrench } from "lucide-react";
import { useMemo, useState } from "react";
import { PainelAgendaColumn } from "../components/painel/PainelAgendaColumn";
import { PainelSearchResults } from "../components/painel/PainelSearchResults";
import type { CatalogEquipment, MovementItem, MovementType, PageKey } from "../types";
import {
  daysOverdue,
  formatDate,
  formatDateTime,
  isMovementOpen,
  isOverdue,
  isScheduleOverdue,
  movementStatusLabel,
  movementStatusStyle
} from "../types/labels";

interface PainelPageProps {
  equipments: CatalogEquipment[];
  movements: MovementItem[];
  dueAlertDays?: number;
  onNavigate: (page: PageKey) => void;
  onNewMovement: (type?: MovementType) => void;
  onSelectMovement: (m: MovementItem) => void;
  onQuickConfirm: (m: MovementItem) => Promise<void>;
  onQuickReturn: (m: MovementItem) => Promise<void>;
}

export function PainelPage({
  equipments,
  movements,
  dueAlertDays = 2,
  onNavigate,
  onNewMovement,
  onSelectMovement,
  onQuickConfirm,
  onQuickReturn
}: PainelPageProps) {
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const now = Date.now();
  const dueWindowMs = Math.max(0, dueAlertDays) * 24 * 60 * 60 * 1000;
  const dueHorizon = now + Math.max(7 * 24 * 60 * 60 * 1000, dueWindowMs);

  const inTiEntries = useMemo(
    () =>
      movements
        .filter((m) => m.movement_type === "entrada" && isMovementOpen(m))
        .sort((a, b) => b.out_at.localeCompare(a.out_at)),
    [movements]
  );

  const outOfTi = useMemo(
    () =>
      movements
        .filter((m) => m.movement_type === "saida" && m.status === "em_uso")
        .sort((a, b) => Number(isOverdue(b, now)) - Number(isOverdue(a, now)) || b.out_at.localeCompare(a.out_at)),
    [movements, now]
  );

  const overdueItems = useMemo(
    () => movements.filter((m) => isOverdue(m, now) || isScheduleOverdue(m, now)),
    [movements, now]
  );

  const upcomingAgenda = useMemo(() => {
    const scheduled = movements
      .filter((m) => m.status === "agendado")
      .map((m) => ({
        key: `sched:${m.client_uuid}`,
        kind: "scheduled" as const,
        iso: m.scheduled_at || m.out_at,
        isOverdue: isScheduleOverdue(m, now),
        movement: m
      }));
    const dueLoans = movements
      .filter((m) => m.movement_type === "saida" && m.status === "em_uso" && !m.is_permanent && m.due_at)
      .filter((m) => new Date(m.due_at!).getTime() <= dueHorizon)
      .map((m) => ({
        key: `due:${m.client_uuid}`,
        kind: "due" as const,
        iso: m.due_at!,
        isOverdue: isOverdue(m, now),
        movement: m
      }));

    return [...scheduled, ...dueLoans]
      .filter((item) => item.isOverdue || new Date(item.iso).getTime() <= dueHorizon)
      .sort((a, b) => Number(b.isOverdue) - Number(a.isOverdue) || a.iso.localeCompare(b.iso));
  }, [movements, now, dueHorizon]);

  const recentActivity = useMemo(
    () => [...movements].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 8),
    [movements]
  );

  const q = search.trim().toLowerCase();
  const matchedMovements = useMemo(() => {
    if (!q) return [];
    return movements
      .filter((m) =>
        [
          m.document_code,
          m.equipment_name,
          m.patrimony,
          m.serial_number,
          m.category,
          m.origin_name,
          m.destination_name,
          m.department_name,
          m.contact_person,
          m.reason,
          m.notes
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 10);
  }, [movements, q]);

  const matchedEquipments = useMemo(() => {
    if (!q) return [];
    return equipments
      .filter((e) => e.active === 1)
      .filter((e) =>
        [e.name, e.patrimony || "", e.category, e.origin, e.reason].join(" ").toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [equipments, q]);

  const runQuick = async (uuid: string, fn: () => Promise<void>) => {
    setBusyId(uuid);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar movimentação.");
    } finally {
      setBusyId(null);
    }
  };

  const todayLabel = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Painel operacional</h1>
          <p className="text-xs capitalize" style={{ color: "var(--text-muted)" }}>
            {todayLabel} · Controle do que chega, sai e está previsto no TI
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="tw-btn" onClick={() => onNewMovement("entrada")}>
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" /> Entrada no TI
          </button>
          <button type="button" className="tw-btn" onClick={() => onNewMovement("saida")}>
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" /> Saída do TI
          </button>
          <button type="button" className="tw-btn tw-btn-primary" onClick={() => onNewMovement()}>
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Nova movimentação
          </button>
        </div>
      </div>

      <div className="relative">
        <Search
          className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: "var(--text-muted)" }}
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Consulta rápida"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por item, patrimônio, nº de série, departamento, motivo ou código MOV..."
          className="tw-input"
          style={{ paddingLeft: "2.4rem" }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="px-3 py-2 rounded-lg text-sm border"
          style={{ backgroundColor: "var(--cin-red-soft)", borderColor: "var(--cin-red)", color: "var(--cin-red)" }}
        >
          {error}
        </div>
      )}

      {q ? (
        <PainelSearchResults
          matchedMovements={matchedMovements}
          matchedEquipments={matchedEquipments}
          onSelectMovement={onSelectMovement}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button type="button" className="tw-stat text-left cursor-pointer" onClick={() => onNavigate("movimentacoes")}>
              <span className="tw-stat-label">No TI agora</span>
              <strong style={{ color: inTiEntries.length ? "var(--warn)" : undefined }}>{inTiEntries.length}</strong>
            </button>
            <button type="button" className="tw-stat text-left cursor-pointer" onClick={() => onNavigate("movimentacoes")}>
              <span className="tw-stat-label">Fora do TI</span>
              <strong style={{ color: outOfTi.length ? "var(--brand)" : undefined }}>{outOfTi.length}</strong>
            </button>
            <button type="button" className="tw-stat text-left cursor-pointer" onClick={() => onNavigate("calendario")}>
              <span className="tw-stat-label">Atrasados</span>
              <strong style={{ color: overdueItems.length ? "var(--cin-red)" : undefined }}>{overdueItems.length}</strong>
            </button>
            <button type="button" className="tw-stat text-left cursor-pointer" onClick={() => onNavigate("calendario")}>
              <span className="tw-stat-label">Agenda (7 dias)</span>
              <strong>{upcomingAgenda.length}</strong>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-5">
              <section className="tw-card p-4 space-y-3" aria-labelledby="panel-inti">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="panel-inti" className="text-sm font-semibold flex items-center gap-2">
                    <Wrench className="w-4 h-4" style={{ color: "var(--warn)" }} aria-hidden="true" />
                    No TI para atendimento ({inTiEntries.length})
                  </h2>
                  <button
                    type="button"
                    className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ color: "var(--brand)" }}
                    onClick={() => onNavigate("movimentacoes")}
                  >
                    Ver tudo <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {inTiEntries.length === 0 ? (
                  <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                    Nenhum item de outros setores aguardando atendimento no TI.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {inTiEntries.slice(0, 8).map((m) => (
                      <li key={m.client_uuid}>
                        <button
                          type="button"
                          onClick={() => onSelectMovement(m)}
                          className="w-full text-left tw-card px-3 py-2.5 flex items-start justify-between gap-3 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                          style={{ backgroundColor: "var(--bg)" }}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-sm font-semibold truncate">
                              <span className="font-mono text-xs mr-1.5" style={{ color: "var(--text-muted)" }}>{m.document_code}</span>
                              {m.equipment_name}
                            </div>
                            <div className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                              De {m.origin_name} · {formatDateTime(m.out_at)}
                            </div>
                            {m.reason && <div className="text-xs font-medium truncate">{m.reason}</div>}
                          </div>
                          <span className="tw-badge shrink-0" style={movementStatusStyle(m)}>
                            {movementStatusLabel(m)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="tw-card p-4 space-y-3" aria-labelledby="panel-out">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="panel-out" className="text-sm font-semibold flex items-center gap-2">
                    <LogOut className="w-4 h-4" style={{ color: "var(--brand)" }} aria-hidden="true" />
                    Saídas em aberto / emprestados ({outOfTi.length})
                  </h2>
                  <button
                    type="button"
                    className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ color: "var(--brand)" }}
                    onClick={() => onNavigate("movimentacoes")}
                  >
                    Gerenciar <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {outOfTi.length === 0 ? (
                  <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                    Nenhum item emprestado ou em uso externo pendente.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {outOfTi.slice(0, 8).map((m) => {
                      const overdue = isOverdue(m, now);
                      return (
                        <li
                          key={m.client_uuid}
                          className="tw-card px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          style={{ backgroundColor: "var(--bg)" }}
                        >
                          <button type="button" onClick={() => onSelectMovement(m)} className="text-left min-w-0 flex-1 cursor-pointer">
                            <div className="text-sm font-semibold truncate">
                              <span className="font-mono text-xs mr-1.5" style={{ color: "var(--text-muted)" }}>{m.document_code}</span>
                              {m.equipment_name}
                            </div>
                            <div className="text-xs truncate" style={{ color: overdue ? "var(--cin-red)" : "var(--text-muted)" }}>
                              {m.destination_name || m.sector_name}
                              {m.contact_person ? ` · ${m.contact_person}` : ""}
                              {m.is_permanent
                                ? " · Instalação fixa"
                                : m.due_at
                                  ? overdue
                                    ? ` · ${daysOverdue(m, now)}d atrasado`
                                    : ` · até ${formatDate(m.due_at)}`
                                  : ""}
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === m.client_uuid}
                            onClick={() => void runQuick(m.client_uuid, () => onQuickReturn(m))}
                            className="tw-btn tw-btn-sm tw-btn-ok shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" /> Devolver
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <PainelAgendaColumn
              upcomingAgenda={upcomingAgenda}
              recentActivity={recentActivity}
              overdueCount={overdueItems.length}
              busyId={busyId}
              onNavigate={onNavigate}
              onSelectMovement={onSelectMovement}
              onQuickConfirm={(m) => void runQuick(m.client_uuid, () => onQuickConfirm(m))}
            />
          </div>
        </>
      )}
    </div>
  );
}
