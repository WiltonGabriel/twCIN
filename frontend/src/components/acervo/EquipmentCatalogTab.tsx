import { Eye, History, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { CatalogEquipment, MovementItem } from "../../types";
import { CONDITION_LABELS, conditionStyle, isOverdue, OWNERSHIP_LABELS } from "../../types/labels";
import { matchEquipmentSector, type SectorFilterOption } from "../../utils/sectorFilters";

interface EquipmentCatalogTabProps {
  equipments: CatalogEquipment[];
  openOutboundByEquip: Map<number, MovementItem>;
  sectorOptions: SectorFilterOption[];
  online: boolean;
  onPrintEquipmentsReport: (items: CatalogEquipment[], title?: string) => void;
  onOpenNew: () => void;
  onMoveEquipment: (eq: CatalogEquipment) => void;
  onOpenDetails: (eq: CatalogEquipment) => void;
  onOpenEdit: (eq: CatalogEquipment) => void;
  onDeleteEquipment: (eq: CatalogEquipment) => void;
  onOpenEquipmentAudit: (eq: CatalogEquipment) => void;
}

export function EquipmentCatalogTab({
  equipments,
  openOutboundByEquip,
  sectorOptions,
  online,
  onPrintEquipmentsReport,
  onOpenNew,
  onMoveEquipment,
  onOpenDetails,
  onOpenEdit,
  onDeleteEquipment,
  onOpenEquipmentAudit
}: EquipmentCatalogTabProps) {
  const [eqFilter, setEqFilter] = useState<"all" | "disponiveis" | "fora" | "atencao" | "inactive">("all");
  const [eqSectorFilter, setEqSectorFilter] = useState("all");
  const [eqSearch, setEqSearch] = useState("");

  const selectedEqSector = useMemo(
    () => (eqSectorFilter === "all" ? null : sectorOptions.find((s) => s.name === eqSectorFilter) ?? null),
    [eqSectorFilter, sectorOptions]
  );

  const filteredEqs = useMemo(() => {
    const q = eqSearch.trim().toLowerCase();
    return equipments
      .filter((eq) => {
        if (eqFilter === "inactive") return eq.active === 0;
        if (eq.active !== 1) return false;
        if (eqFilter === "disponiveis") return eq.condition_status === "disponivel";
        if (eqFilter === "fora") return openOutboundByEquip.has(eq.id);
        if (eqFilter === "atencao") return eq.condition_status === "manutencao" || eq.condition_status === "avaliacao";
        return true;
      })
      .filter((eq) => (!selectedEqSector ? true : matchEquipmentSector(eq, selectedEqSector)))
      .filter(
        (eq) =>
          !q ||
          [eq.name, eq.patrimony || "", eq.category, eq.origin, eq.reason, eq.notes].join(" ").toLowerCase().includes(q)
      )
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [equipments, eqFilter, openOutboundByEquip, selectedEqSector, eqSearch]);

  return (
    <section className="tw-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Cadastro opcional para itens recorrentes da TI. Você pode registrar movimentações sem cadastrar aqui primeiro.
        </p>
        <div className="flex gap-2">
          <button type="button" className="tw-btn" onClick={() => onPrintEquipmentsReport(filteredEqs, "Catálogo de equipamentos")}>
            <Printer className="w-4 h-4" aria-hidden="true" /> PDF
          </button>
          <button type="button" className="tw-btn tw-btn-primary" onClick={onOpenNew}>
            <Plus className="w-4 h-4" aria-hidden="true" /> Novo equipamento
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", "Ativos"],
              ["disponiveis", "Disponíveis"],
              ["fora", "Fora do TI"],
              ["atencao", "Manutenção / avaliação"],
              ["inactive", "Inativos"]
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={eqFilter === k}
              onClick={() => setEqFilter(k)}
              className="px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer"
              style={
                eqFilter === k
                  ? { backgroundColor: "var(--brand-soft)", borderColor: "var(--brand)", color: "var(--brand)" }
                  : { borderColor: "var(--border)", color: "var(--text-muted)" }
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Filtrar por setor de origem" value={eqSectorFilter} onChange={(e) => setEqSectorFilter(e.target.value)} className="tw-input sm:w-48">
            <option value="all">Todos os setores</option>
            {sectorOptions.map((s) => (
              <option key={s.name} value={s.name}>{s.name}</option>
            ))}
          </select>
          <input
            type="search"
            aria-label="Buscar no catálogo"
            value={eqSearch}
            onChange={(e) => setEqSearch(e.target.value)}
            placeholder="Nome, patrimônio..."
            className="tw-input sm:w-56"
          />
        </div>
      </div>

      {filteredEqs.length === 0 ? (
        <p className="text-sm py-6 text-center" style={{ color: "var(--text-muted)" }}>
          Nenhum equipamento encontrado neste filtro.
        </p>
      ) : (
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Catálogo de equipamentos">
          <table className="tw-table responsive-table">
            <thead>
              <tr>
                <th scope="col">Equipamento</th>
                <th scope="col">Patrimônio</th>
                <th scope="col">Posse / Origem</th>
                <th scope="col">Situação</th>
                <th scope="col">Onde está</th>
                <th scope="col"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {filteredEqs.map((eq) => {
                const out = openOutboundByEquip.get(eq.id);
                return (
                  <tr key={eq.client_uuid}>
                    <td data-label="Equipamento">
                      <div className="font-semibold">{eq.name}</div>
                      <div className="text-xs" style={{ color: "var(--text-muted)" }}>{eq.category || "Sem categoria"}</div>
                    </td>
                    <td data-label="Patrimônio" className="font-mono text-xs">{eq.patrimony || "-"}</td>
                    <td data-label="Posse / Origem" className="text-xs">
                      <div>{OWNERSHIP_LABELS[eq.ownership_type]}</div>
                      {eq.origin && <div style={{ color: "var(--text-muted)" }}>{eq.origin}</div>}
                    </td>
                    <td data-label="Situação">
                      <span className="tw-badge" style={conditionStyle(eq.condition_status)}>
                        {CONDITION_LABELS[eq.condition_status]}
                      </span>
                    </td>
                    <td data-label="Onde está" className="text-xs">
                      {out ? (
                        <span>
                          {out.destination_name || out.sector_name}
                          <span className="block" style={{ color: isOverdue(out) ? "var(--cin-red)" : "var(--text-muted)" }}>
                            {out.document_code}
                          </span>
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>No TI</span>
                      )}
                    </td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <button type="button" className="tw-btn tw-btn-sm" onClick={() => onMoveEquipment(eq)}>
                          Movimentar
                        </button>
                        <button
                          type="button"
                          className="tw-btn tw-btn-sm"
                          aria-label={`Ver detalhes de ${eq.name}`}
                          title="Ver detalhes"
                          onClick={() => onOpenDetails(eq)}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="tw-btn tw-btn-sm"
                          aria-label={`Editar ${eq.name}`}
                          title="Editar"
                          onClick={() => onOpenEdit(eq)}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        {eq.id > 0 && (
                          <button
                            type="button"
                            className="tw-btn tw-btn-sm"
                            aria-label={`Auditoria de ${eq.name}`}
                            title="Histórico de auditoria"
                            onClick={() => onOpenEquipmentAudit(eq)}
                          >
                            <History className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="tw-btn tw-btn-sm tw-btn-danger"
                          disabled={!online || eq.id <= 0 || Boolean(out)}
                          aria-label={`Excluir ${eq.name}`}
                          title={
                            out
                              ? `Fora na movimentação ${out.document_code}`
                              : !online
                                ? "Exige conexão para excluir"
                                : "Excluir equipamento"
                          }
                          onClick={() => onDeleteEquipment(eq)}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
