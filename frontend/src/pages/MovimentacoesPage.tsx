import { Plus, Printer, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { MovementsTable } from "../components/movimentacoes/MovementsTable";
import type { CatalogEquipment, CatalogSector, MovementItem, MovementStatus, MovementType } from "../types";
import {
  isMovementOpen,
  isMovementScheduled,
  MOVEMENT_STATUS_LABELS
} from "../types/labels";
import { collectSectorFilterOptions, isIsoInLocalDateRange, matchMovementSector } from "../utils/sectorFilters";

interface MovimentacoesPageProps {
  items: MovementItem[];
  equipments: CatalogEquipment[];
  sectors: CatalogSector[];
  online?: boolean;
  onNewMovement: (type?: MovementType) => void;
  onSelectMovement: (m: MovementItem) => void;
  onEditMovement?: (m: MovementItem) => void;
  onDeleteMovement?: (m: MovementItem) => Promise<void>;
  onQuickConfirm: (m: MovementItem) => Promise<void>;
  onQuickReturn: (m: MovementItem) => Promise<void>;
  onPrintSingle: (m: MovementItem) => void;
  onPrintList: (items: MovementItem[], title?: string) => void;
}

type TabKey = "andamento" | "agendadas" | "historico";

export function MovimentacoesPage({
  items,
  equipments,
  sectors,
  online = true,
  onNewMovement,
  onSelectMovement,
  onEditMovement,
  onDeleteMovement,
  onQuickConfirm,
  onQuickReturn,
  onPrintSingle,
  onPrintList
}: MovimentacoesPageProps) {
  const [tab, setTab] = useState<TabKey>("andamento");
  const [typeFilter, setTypeFilter] = useState<"all" | MovementType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | MovementStatus>("all");
  const [sectorFilter, setSectorFilter] = useState("all");
  const [originQuery, setOriginQuery] = useState("");
  const [destQuery, setDestQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MovementItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const sectorOptions = useMemo(
    () => collectSectorFilterOptions(sectors, equipments, items),
    [sectors, equipments, items]
  );

  const counts = useMemo(() => {
    const andamento = items.filter((m) => isMovementOpen(m)).length;
    const agendadas = items.filter((m) => isMovementScheduled(m)).length;
    return { andamento, agendadas, historico: items.length };
  }, [items]);

  const selectedSectorOpt = useMemo(
    () => (sectorFilter === "all" ? null : sectorOptions.find((s) => s.name === sectorFilter) ?? { id: null, name: sectorFilter }),
    [sectorFilter, sectorOptions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const oq = originQuery.trim().toLowerCase();
    const dq = destQuery.trim().toLowerCase();

    return items
      .filter((m) => {
        if (tab === "andamento" && !isMovementOpen(m)) return false;
        if (tab === "agendadas" && !isMovementScheduled(m)) return false;
        if (typeFilter !== "all" && m.movement_type !== typeFilter) return false;
        if (statusFilter !== "all" && m.status !== statusFilter) return false;
        if (selectedSectorOpt && !matchMovementSector(m, selectedSectorOpt)) return false;
        if (oq && !`${m.origin_name} ${m.origin_location}`.toLowerCase().includes(oq)) return false;
        if (dq && !`${m.destination_name} ${m.destination_location}`.toLowerCase().includes(dq)) return false;
        const refIso = m.status === "agendado" ? m.scheduled_at || m.out_at : m.out_at;
        if (!isIsoInLocalDateRange(refIso, fromDate, toDate)) return false;
        if (q) {
          const hay = [
            m.document_code,
            m.equipment_name,
            m.patrimony,
            m.serial_number,
            m.category,
            m.origin_name,
            m.destination_name,
            m.department_name,
            m.origin_location,
            m.destination_location,
            m.contact_person,
            m.return_person,
            m.reason,
            m.notes,
            m.registered_by_name
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (tab === "agendadas") {
          return (a.scheduled_at || a.out_at).localeCompare(b.scheduled_at || b.out_at);
        }
        return b.out_at.localeCompare(a.out_at) || b.id - a.id;
      });
  }, [items, tab, typeFilter, statusFilter, selectedSectorOpt, originQuery, destQuery, fromDate, toDate, search]);

  const hasExtraFilters =
    typeFilter !== "all" ||
    statusFilter !== "all" ||
    sectorFilter !== "all" ||
    Boolean(originQuery || destQuery || fromDate || toDate || search);

  const clearFilters = () => {
    setTypeFilter("all");
    setStatusFilter("all");
    setSectorFilter("all");
    setOriginQuery("");
    setDestQuery("");
    setFromDate("");
    setToDate("");
    setSearch("");
  };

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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Movimentações</h1>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Entradas no TI, saídas, transferências, agendamentos e histórico completo
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="tw-btn"
            onClick={() =>
              onPrintList(
                filtered,
                tab === "andamento"
                  ? "Movimentações em andamento"
                  : tab === "agendadas"
                    ? "Movimentações agendadas"
                    : "Histórico de movimentações"
              )
            }
          >
            <Printer className="w-4 h-4" aria-hidden="true" /> Exportar PDF
          </button>
          <button type="button" className="tw-btn tw-btn-primary" onClick={() => onNewMovement()}>
            <Plus className="w-4 h-4" aria-hidden="true" /> Nova movimentação
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="px-3 py-2 rounded-lg text-sm border" style={{ backgroundColor: "var(--cin-red-soft)", borderColor: "var(--cin-red)", color: "var(--cin-red)" }}>
          {error}
        </div>
      )}

      <section className="tw-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--border)" }}>
          <div role="tablist" aria-label="Visões de movimentações" className="flex flex-wrap gap-1">
            {(
              [
                ["andamento", `Em andamento (${counts.andamento})`],
                ["agendadas", `Agendadas (${counts.agendadas})`],
                ["historico", `Histórico completo (${counts.historico})`]
              ] as Array<[TabKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => {
                  setTab(key);
                  setStatusFilter("all");
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={
                  tab === key
                    ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por tipo">
            {(
              [
                ["all", "Todos os tipos"],
                ["entrada", "Entradas"],
                ["saida", "Saídas"],
                ["transferencia", "Transferências"]
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={typeFilter === k}
                onClick={() => setTypeFilter(k)}
                className="px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer"
                style={
                  typeFilter === k
                    ? { backgroundColor: "var(--brand-soft)", borderColor: "var(--brand)", color: "var(--brand)" }
                    : { borderColor: "var(--border)", color: "var(--text-muted)" }
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <search className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
          <div className="lg:col-span-4 relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Buscar movimentações"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Item, patrimônio, série, motivo, pessoa..."
              className="tw-input"
              style={{ paddingLeft: "2.25rem" }}
            />
          </div>

          <div className="lg:col-span-2">
            <select aria-label="Filtrar por departamento" value={sectorFilter} onChange={(e) => setSectorFilter(e.target.value)} className="tw-input">
              <option value="all">Todos os setores</option>
              {sectorOptions.map((s) => (
                <option key={s.name} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select aria-label="Filtrar por situação" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "all" | MovementStatus)} className="tw-input">
              <option value="all">Todas situações</option>
              {(Object.keys(MOVEMENT_STATUS_LABELS) as MovementStatus[]).map((st) => (
                <option key={st} value={st}>{MOVEMENT_STATUS_LABELS[st]}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <input type="date" aria-label="Data inicial" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="tw-input" title="Período: de" />
          </div>

          <div className="lg:col-span-2">
            <input type="date" aria-label="Data final" value={toDate} onChange={(e) => setToDate(e.target.value)} className="tw-input" title="Período: até" />
          </div>

          {(tab === "historico" || originQuery || destQuery) && (
            <>
              <div className="lg:col-span-3">
                <input type="text" aria-label="Filtrar por origem" value={originQuery} onChange={(e) => setOriginQuery(e.target.value)} placeholder="Filtrar origem..." className="tw-input" />
              </div>
              <div className="lg:col-span-3">
                <input type="text" aria-label="Filtrar por destino" value={destQuery} onChange={(e) => setDestQuery(e.target.value)} placeholder="Filtrar destino..." className="tw-input" />
              </div>
            </>
          )}

          {hasExtraFilters && (
            <div className="lg:col-span-2">
              <button type="button" onClick={clearFilters} className="tw-btn w-full">
                Limpar filtros
              </button>
            </div>
          )}
        </search>

        <MovementsTable
          items={filtered}
          isScheduledTab={tab === "agendadas"}
          busyId={busyId}
          online={online}
          onSelectMovement={onSelectMovement}
          onEditMovement={onEditMovement}
          onDeleteMovement={
            onDeleteMovement
              ? (m) => {
                  setDeleteError(null);
                  setConfirmDelete(m);
                }
              : undefined
          }
          onQuickConfirm={(m) => void runQuick(m.client_uuid, () => onQuickConfirm(m))}
          onQuickReturn={(m) => void runQuick(m.client_uuid, () => onQuickReturn(m))}
          onPrintSingle={onPrintSingle}
        />
      </section>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={confirmDelete ? `Excluir ${confirmDelete.document_code}?` : ""}
        description={
          confirmDelete
            ? `A movimentação de "${confirmDelete.equipment_name}" e toda a sua linha do tempo serão excluídas definitivamente.`
            : ""
        }
        confirmLabel="Excluir movimentação"
        busy={deleteBusy}
        error={deleteError}
        onConfirm={async () => {
          if (!confirmDelete || !onDeleteMovement) return;
          setDeleteBusy(true);
          setDeleteError(null);
          try {
            await onDeleteMovement(confirmDelete);
            setConfirmDelete(null);
          } catch (err) {
            setDeleteError(err instanceof Error ? err.message : "Erro ao excluir movimentação.");
          } finally {
            setDeleteBusy(false);
          }
        }}
        onCancel={() => {
          if (!deleteBusy) setConfirmDelete(null);
        }}
      />
    </div>
  );
}
