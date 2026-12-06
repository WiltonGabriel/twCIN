import type { MovementItem, PublicSettings } from "../../types";
import { MOVEMENT_TYPE_LABELS, movementStatusLabel } from "../../types/labels";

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

function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("pt-BR");
}

export function MovementReceiptDocument({ item: m, settings }: { item: MovementItem; settings: PublicSettings }) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border border-slate-300 rounded-lg p-4">
        <div>
          <span className="text-slate-500 block">Item / Equipamento</span>
          <strong className="text-sm">{m.equipment_name}</strong>
        </div>
        <div>
          <span className="text-slate-500 block">Patrimônio / Nº de série</span>
          <strong className="text-sm font-mono">
            {[m.patrimony, m.serial_number].filter(Boolean).join(" · ") || "-"}
          </strong>
        </div>
        <div>
          <span className="text-slate-500 block">Tipo / Situação</span>
          <strong>
            {MOVEMENT_TYPE_LABELS[m.movement_type]} · {movementStatusLabel(m)}
          </strong>
        </div>
        <div>
          <span className="text-slate-500 block">Categoria</span>
          <strong>{m.category || "-"}</strong>
        </div>
        <div>
          <span className="text-slate-500 block">Origem</span>
          <strong>
            {m.origin_name || "-"}
            {m.origin_location ? ` (${m.origin_location})` : ""}
          </strong>
        </div>
        <div>
          <span className="text-slate-500 block">Destino</span>
          <strong>
            {m.destination_name || m.sector_name || "-"}
            {m.destination_location || m.install_location
              ? ` (${m.destination_location || m.install_location})`
              : ""}
          </strong>
        </div>
        <div>
          <span className="text-slate-500 block">Responsável (entrega/recebimento)</span>
          <strong>{m.contact_person || m.received_by || "-"}</strong>
        </div>
        <div>
          <span className="text-slate-500 block">Registrado no TI por</span>
          <strong>{m.registered_by_name}</strong>
        </div>
        {m.scheduled_at && (
          <div>
            <span className="text-slate-500 block">Data prevista</span>
            <strong>{formatDateTime(m.scheduled_at)}</strong>
          </div>
        )}
        {m.status !== "agendado" && (
          <div>
            <span className="text-slate-500 block">Data efetiva</span>
            <strong>{formatDateTime(m.out_at)}</strong>
          </div>
        )}
        {m.due_at && (
          <div>
            <span className="text-slate-500 block">Devolução prevista</span>
            <strong>{formatDateOnly(m.due_at)}</strong>
          </div>
        )}
        {(m.completed_at || m.returned_at) && (
          <div>
            <span className="text-slate-500 block">Conclusão / Devolução efetiva</span>
            <strong>{formatDateTime(m.completed_at || m.returned_at)}</strong>
          </div>
        )}
        {m.return_person && (
          <div>
            <span className="text-slate-500 block">Recebido na devolução/conclusão por</span>
            <strong>{m.return_person}</strong>
          </div>
        )}
        <div className="sm:col-span-2">
          <span className="text-slate-500 block">Motivo</span>
          <strong>{m.reason || "-"}</strong>
        </div>
        {m.notes && (
          <div className="sm:col-span-2">
            <span className="text-slate-500 block">Observações</span>
            <span className="whitespace-pre-line">{m.notes}</span>
          </div>
        )}
      </div>

      <p className="text-xs leading-relaxed pt-2">
        {m.movement_type === "entrada"
          ? "Confirmamos o registro de entrada/atendimento do item acima junto ao setor de Tecnologia da Informação."
          : m.movement_type === "saida" && m.status !== "devolvido"
            ? "Declaro ter recebido o item acima em boas condições, comprometendo-me a zelar por ele e devolvê-lo ao setor de TI conforme combinado."
            : "Registro operacional emitido para controle interno de movimentações do setor de TI."}
        {settings.loan_term_footer ? ` ${settings.loan_term_footer}` : ""}
      </p>

      <div className="pt-10 grid grid-cols-2 gap-10 text-center text-xs">
        <div className="border-t border-slate-500 pt-2">TI: {m.registered_by_name}</div>
        <div className="border-t border-slate-500 pt-2">
          Setor / Responsável: {m.return_person || m.contact_person || m.received_by || "____________________________"}
        </div>
      </div>
    </>
  );
}
