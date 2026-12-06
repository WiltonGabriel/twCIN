import type { CatalogEquipment, MovementItem } from "../../types";
import { CONDITION_LABELS, MOVEMENT_TYPE_LABELS, movementStatusLabel, OWNERSHIP_LABELS } from "../../types/labels";

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function MovementsReportTable({ items }: { items: MovementItem[] }) {
  return (
    <table className="w-full text-xs border-collapse">
      <thead>
        <tr className="border-b-2 border-slate-400 text-left">
          <th scope="col" className="py-2 pr-2">Código</th>
          <th scope="col" className="py-2 pr-2">Tipo</th>
          <th scope="col" className="py-2 pr-2">Item / Patrimônio</th>
          <th scope="col" className="py-2 pr-2">Fluxo</th>
          <th scope="col" className="py-2 pr-2">Motivo</th>
          <th scope="col" className="py-2 pr-2">Data</th>
          <th scope="col" className="py-2">Situação</th>
        </tr>
      </thead>
      <tbody>
        {items.map((m) => (
          <tr key={m.client_uuid} className="border-b border-slate-200">
            <td className="py-2 pr-2 font-mono">{m.document_code}</td>
            <td className="py-2 pr-2">{MOVEMENT_TYPE_LABELS[m.movement_type]}</td>
            <td className="py-2 pr-2">
              {m.equipment_name}
              {m.patrimony ? ` (${m.patrimony})` : ""}
            </td>
            <td className="py-2 pr-2">
              {m.origin_name} → {m.destination_name || m.sector_name}
            </td>
            <td className="py-2 pr-2">{m.reason || "-"}</td>
            <td className="py-2 pr-2">{formatDateTime(m.status === "agendado" ? m.scheduled_at || m.out_at : m.out_at)}</td>
            <td className="py-2">{movementStatusLabel(m)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function EquipmentsReportTable({ items }: { items: CatalogEquipment[] }) {
  return (
    <table className="w-full text-xs border-collapse">
      <thead>
        <tr className="border-b-2 border-slate-400 text-left">
          <th scope="col" className="py-2 pr-2">Equipamento</th>
          <th scope="col" className="py-2 pr-2">Patrimônio</th>
          <th scope="col" className="py-2 pr-2">Categoria</th>
          <th scope="col" className="py-2 pr-2">Classificação</th>
          <th scope="col" className="py-2 pr-2">Situação</th>
          <th scope="col" className="py-2">Origem</th>
        </tr>
      </thead>
      <tbody>
        {items.map((eq) => (
          <tr key={eq.client_uuid} className="border-b border-slate-200">
            <td className="py-2 pr-2">{eq.name}</td>
            <td className="py-2 pr-2 font-mono">{eq.patrimony || "-"}</td>
            <td className="py-2 pr-2">{eq.category || "-"}</td>
            <td className="py-2 pr-2">{OWNERSHIP_LABELS[eq.ownership_type]}</td>
            <td className="py-2 pr-2">{CONDITION_LABELS[eq.condition_status]}</td>
            <td className="py-2">{eq.origin || "-"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SectorDossierTable({ movements }: { movements: MovementItem[] }) {
  if (movements.length === 0) {
    return <p className="text-xs text-slate-500">Nenhuma movimentação registrada para este setor no período.</p>;
  }
  return (
    <table className="w-full text-xs border-collapse">
      <thead>
        <tr className="border-b-2 border-slate-400 text-left">
          <th scope="col" className="py-1.5 pr-2">Código</th>
          <th scope="col" className="py-1.5 pr-2">Tipo</th>
          <th scope="col" className="py-1.5 pr-2">Item</th>
          <th scope="col" className="py-1.5 pr-2">Origem → Destino</th>
          <th scope="col" className="py-1.5 pr-2">Motivo</th>
          <th scope="col" className="py-1.5 pr-2">Data</th>
          <th scope="col" className="py-1.5">Situação</th>
        </tr>
      </thead>
      <tbody>
        {movements.map((m) => (
          <tr key={m.client_uuid} className="border-b border-slate-200">
            <td className="py-1.5 pr-2 font-mono">{m.document_code}</td>
            <td className="py-1.5 pr-2">{MOVEMENT_TYPE_LABELS[m.movement_type]}</td>
            <td className="py-1.5 pr-2">
              {m.equipment_name}
              {m.patrimony ? ` (${m.patrimony})` : ""}
            </td>
            <td className="py-1.5 pr-2">
              {m.origin_name} → {m.destination_name || m.sector_name}
            </td>
            <td className="py-1.5 pr-2">{m.reason || "-"}</td>
            <td className="py-1.5 pr-2">{formatDateTime(m.out_at)}</td>
            <td className="py-1.5">
              {movementStatusLabel(m)}
              {m.completed_at || m.returned_at
                ? ` (${formatDateTime(m.completed_at || m.returned_at)})`
                : ""}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
