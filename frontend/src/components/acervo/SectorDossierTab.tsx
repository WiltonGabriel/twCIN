import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Eye,
  Printer,
  Search
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { CatalogEquipment, CatalogSector, MovementItem } from "../../types";
import {
  daysOverdue,
  formatDate,
  formatDateTime,
  isMovementClosed,
  isMovementOpen,
  isMovementScheduled,
  isOverdue,
  MOVEMENT_TYPE_SHORT,
  movementStatusLabel,
  movementStatusStyle
} from "../../types/labels";
import { isIsoInLocalDateRange, matchMovementSector, type SectorFilterOption } from "../../utils/sectorFilters";

interface SectorDossierTabProps {
  sectorOptions: SectorFilterOption[];
  sectors: CatalogSector[];
  movements: MovementItem[];
  equipments: CatalogEquipment[];
  onSelectMovement: (m: MovementItem) => void;
  onPrintMovement: (m: MovementItem) => void;
  onPrintDossier: (payload: { sectorName: string; periodLabel: string; movements: MovementItem[] }) => void;
}

export function SectorDossierTab({
  sectorOptions,
  sectors,
  movements,
  onSelectMovement,
  onPrintMovement,
  onPrintDossier
}: SectorDossierTabProps) {
  const [selectedSectorName, setSelectedSectorName] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sectorSearch, setSectorSearch] = useState("");

  useEffect(() => {
    if (sectorOptions.length === 0) return;
    if (selectedSectorName && sectorOptions.some((s) => s.name === selectedSectorName)) return;
    const def = sectors.find((s) => s.active === 1 && s.is_default === 1);
    const activeChoice = sectorOptions.find((opt) => movements.some((m) => matchMovementSector(m, opt)));
    setSelectedSectorName(activeChoice?.name || def?.name || sectorOptions[0].name);
  }, [sectorOptions, selectedSectorName, sectors, movements]);

  const activeSector = useMemo(
    () => sectorOptions.find((s) => s.name === selectedSectorName) ?? null,
    [sectorOptions, selectedSectorName]
  );

  const sectorMovements = useMemo(() => {
    if (!activeSector) return [];
    const q = sectorSearch.trim().toLowerCase();
    return movements
      .filter((m) => matchMovementSector(m, activeSector))
      .filter(
        (m) =>
          isIsoInLocalDateRange(m.out_at, fromDate, toDate) ||
          isIsoInLocalDateRange(m.completed_at || m.returned_at, fromDate, toDate)
      )
      .filter(
        (m) =>
          !q ||
          [
            m.document_code,
            m.equipment_name,
            m.patrimony,
            m.origin_name,
            m.destination_name,
            m.contact_person,
            m.reason,
            m.notes
          ]
            .join(" ")
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => b.out_at.localeCompare(a.out_at));
  }, [activeSector, movements, fromDate, toDate, sectorSearch]);

  const sectorInTi = sectorMovements.filter((m) => m.movement_type === "entrada" && isMovementOpen(m));
  const sectorWithOut = sectorMovements.filter((m) => m.movement_type === "saida" && isMovementOpen(m));
  const sectorScheduled = sectorMovements.filter((m) => isMovementScheduled(m));
  const sectorClosed = sectorMovements.filter(
    (m) => isMovementClosed(m) || (m.movement_type === "transferencia" && !isMovementScheduled(m))
  );

  const periodLabel =
    fromDate || toDate
      ? `Período: ${fromDate ? formatDate(`${fromDate}T12:00:00`) : "início"} até ${toDate ? formatDate(`${toDate}T12:00:00`) : "hoje"}`
      : "Todo o período";

  const renderMovementTable = (list: MovementItem[], emptyText: string) =>
    list.length === 0 ? (
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>{emptyText}</p>
    ) : (
      <div className="table-wrapper" tabIndex={0} role="region" aria-label="Movimentações do setor">
        <table className="tw-table responsive-table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Tipo / Fluxo</th>
              <th scope="col">Motivo</th>
              <th scope="col">Data</th>
              <th scope="col">Situação</th>
              <th scope="col"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.client_uuid}>
                <td data-label="Item">
                  <button type="button" onClick={() => onSelectMovement(m)} className="text-left cursor-pointer hover:underline">
                    <div className="font-semibold">{m.equipment_name}</div>
                    <div className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                      {m.document_code}
                      {m.patrimony ? ` · ${m.patrimony}` : ""}
                    </div>
                  </button>
                </td>
                <td data-label="Tipo / Fluxo">
                  <div className="text-xs font-medium">{MOVEMENT_TYPE_SHORT[m.movement_type]}</div>
                  <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {m.origin_name} → {m.destination_name}
                  </div>
                </td>
                <td data-label="Motivo" className="text-xs">{m.reason || "-"}</td>
                <td data-label="Data" className="text-xs">
                  {formatDateTime(m.status === "agendado" ? m.scheduled_at || m.out_at : m.out_at)}
                  {m.due_at && m.status === "em_uso" && (
                    <div style={{ color: isOverdue(m) ? "var(--cin-red)" : "var(--text-muted)" }}>
                      {isOverdue(m) ? `${daysOverdue(m)}d atraso` : `até ${formatDate(m.due_at)}`}
                    </div>
                  )}
                </td>
                <td data-label="Situação">
                  <span className="tw-badge" style={movementStatusStyle(m)}>{movementStatusLabel(m)}</span>
                </td>
                <td>
                  <div className="flex justify-end gap-1.5">
                    <button type="button" className="tw-btn tw-btn-sm" onClick={() => onSelectMovement(m)}>
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Abrir
                    </button>
                    <button type="button" className="tw-btn tw-btn-sm" onClick={() => onPrintMovement(m)}>
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <>
      <section className="tw-card p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label htmlFor="dossier-sector" className="tw-label">Departamento / Setor</label>
            <select
              id="dossier-sector"
              value={selectedSectorName}
              onChange={(e) => setSelectedSectorName(e.target.value)}
              className="tw-input"
            >
              {sectorOptions.length === 0 && <option value="">Nenhum setor encontrado</option>}
              {sectorOptions.map((opt) => (
                <option key={opt.name} value={opt.name}>{opt.name}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="dossier-from" className="tw-label">De</label>
            <input id="dossier-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="tw-input" />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="dossier-to" className="tw-label">Até</label>
            <input id="dossier-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="tw-input" />
          </div>
          <div className="md:col-span-4 flex gap-2 items-end">
            <div className="flex-1 relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-muted)" }} aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar neste setor"
                value={sectorSearch}
                onChange={(e) => setSectorSearch(e.target.value)}
                placeholder="Item, motivo, pessoa..."
                className="tw-input"
                style={{ paddingLeft: "2.25rem" }}
              />
            </div>
            <button
              type="button"
              disabled={!activeSector}
              onClick={() => activeSector && onPrintDossier({ sectorName: activeSector.name, periodLabel, movements: sectorMovements })}
              className="tw-btn tw-btn-primary shrink-0"
            >
              <Printer className="w-4 h-4" aria-hidden="true" /> Dossiê PDF
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="tw-stat">
          <span className="tw-stat-label">Do setor no TI agora</span>
          <strong style={{ color: sectorInTi.length ? "var(--warn)" : undefined }}>{sectorInTi.length}</strong>
        </div>
        <div className="tw-stat">
          <span className="tw-stat-label">Da TI com o setor</span>
          <strong style={{ color: sectorWithOut.length ? "var(--brand)" : undefined }}>{sectorWithOut.length}</strong>
        </div>
        <div className="tw-stat">
          <span className="tw-stat-label">Agendados</span>
          <strong>{sectorScheduled.length}</strong>
        </div>
        <div className="tw-stat">
          <span className="tw-stat-label">Encerrados / Transferências</span>
          <strong style={{ color: "var(--ok)" }}>{sectorClosed.length}</strong>
        </div>
      </div>

      <section className="tw-card p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <ArrowDownLeft className="w-4 h-4" style={{ color: "var(--warn)" }} aria-hidden="true" />
          Do setor atualmente no TI ({sectorInTi.length})
        </h2>
        {renderMovementTable(sectorInTi, "Nenhum item deste setor aguardando no TI.")}
      </section>

      <section className="tw-card p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <ArrowUpRight className="w-4 h-4" style={{ color: "var(--brand)" }} aria-hidden="true" />
          Equipamentos da TI atualmente com o setor ({sectorWithOut.length})
        </h2>
        {renderMovementTable(sectorWithOut, "Nenhum equipamento da TI emprestado ou instalado neste setor.")}
      </section>

      {sectorScheduled.length > 0 && (
        <section className="tw-card p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <CalendarClock className="w-4 h-4" style={{ color: "var(--brand)" }} aria-hidden="true" />
            Movimentações agendadas ({sectorScheduled.length})
          </h2>
          {renderMovementTable(sectorScheduled, "")}
        </section>
      )}

      <section className="tw-card p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" style={{ color: "var(--ok)" }} aria-hidden="true" />
          Histórico encerrado e transferências ({sectorClosed.length})
        </h2>
        {renderMovementTable(sectorClosed, "Nenhum histórico encerrado neste filtro.")}
      </section>
    </>
  );
}
