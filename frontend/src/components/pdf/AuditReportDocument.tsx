import type { AuditLogItem } from "../../types";

function formatDateTime(iso: string): string {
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

export function AuditReportDocument({
  items,
  filterSummary
}: {
  items: AuditLogItem[];
  filterSummary: string;
}) {
  return (
    <div className="space-y-3">
      <div className="text-xs text-slate-600 border border-slate-300 rounded-lg px-3 py-2 bg-slate-50 flex flex-wrap justify-between gap-2">
        <span>
          <strong>Filtros:</strong> {filterSummary || "Sem filtro aplicado"}
        </span>
        <span>
          <strong>Registros no relatório:</strong> {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-slate-600">Nenhum registro de auditoria exibido para este filtro.</p>
      ) : (
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-400 text-left">
              <th scope="col" className="py-1.5 pr-2">Data / Hora</th>
              <th scope="col" className="py-1.5 pr-2">Usuário</th>
              <th scope="col" className="py-1.5 pr-2">Ação / Entidade</th>
              <th scope="col" className="py-1.5 pr-2">Resumo</th>
              <th scope="col" className="py-1.5">IP</th>
            </tr>
          </thead>
          <tbody>
            {items.map((log) => (
              <tr key={log.id} className="border-b border-slate-200 align-top">
                <td className="py-1.5 pr-2 whitespace-nowrap font-mono">{formatDateTime(log.created_at)}</td>
                <td className="py-1.5 pr-2 font-medium">{log.user_name}</td>
                <td className="py-1.5 pr-2 whitespace-nowrap">
                  <span className="font-semibold">{log.action}</span>
                  <span className="block text-[11px] text-slate-600">{log.entity}</span>
                </td>
                <td className="py-1.5 pr-2">{log.summary}</td>
                <td className="py-1.5 font-mono text-[11px] text-slate-600">{log.ip_address || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
