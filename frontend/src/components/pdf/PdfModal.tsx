import { Printer, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { AuditLogItem, CatalogEquipment, MovementEventItem, MovementItem, PublicSettings } from "../../types";
import { MOVEMENT_TYPE_LABELS } from "../../types/labels";
import type { CalendarEvent } from "../../utils/calendar";
import { AuditReportDocument } from "./AuditReportDocument";
import { CalendarAgendaDocument } from "./CalendarAgendaDocument";
import { MovementReceiptDocument } from "./MovementReceiptDocument";
import { EquipmentsReportTable, MovementsReportTable, SectorDossierTable } from "./PdfTables";

export type PdfPayload =
  | { kind: "movement"; item: MovementItem; events?: MovementEventItem[] }
  | { kind: "movements_report"; title: string; items: MovementItem[]; issuedBy: string }
  | { kind: "equipments_report"; title: string; items: CatalogEquipment[]; issuedBy: string }
  | {
      kind: "sector_dossier";
      sectorName: string;
      periodLabel: string;
      movements: MovementItem[];
      issuedBy: string;
    }
  | {
      kind: "calendar_agenda";
      periodLabel: string;
      events: CalendarEvent[];
      issuedBy: string;
    }
  | {
      kind: "audit_report";
      filterSummary: string;
      items: AuditLogItem[];
      issuedBy: string;
    };

interface PdfModalProps {
  payload: PdfPayload | null;
  settings: PublicSettings;
  onClose: () => void;
}

export function PdfModal({ payload, settings, onClose }: PdfModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (payload && !dialog.open) dialog.showModal();
    else if (!payload && dialog.open) dialog.close();
  }, [payload]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  if (!payload) {
    return <dialog ref={dialogRef} className="hidden" />;
  }

  const subtitleText =
    payload.kind === "movement"
      ? `Comprovante de ${MOVEMENT_TYPE_LABELS[payload.item.movement_type]}`
      : payload.kind === "sector_dossier"
        ? `Dossiê do Setor: ${payload.sectorName}${payload.periodLabel ? ` · ${payload.periodLabel}` : ""}`
        : payload.kind === "calendar_agenda"
          ? `Agenda Operacional · ${payload.periodLabel}`
          : payload.kind === "audit_report"
            ? "Relatório de Auditoria"
            : payload.title;

  const orgMeta = [settings.org_document, settings.org_address, settings.org_contact].filter(Boolean).join(" · ");

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pdf-dialog-title"
      className="print-dialog m-auto w-[min(94vw,860px)] max-h-[90vh] rounded-xl p-0 overflow-auto shadow-xl"
    >
      <div
        className="no-print sticky top-0 z-10 px-5 py-3 border-b flex items-center justify-between gap-3"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <h2 id="pdf-dialog-title" className="text-sm font-semibold">
          Visualização para Impressão / PDF
        </h2>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => window.print()} className="tw-btn tw-btn-sm tw-btn-primary">
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            Imprimir / Salvar PDF
          </button>
          <button type="button" onClick={onClose} aria-label="Fechar" className="tw-btn tw-btn-sm">
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Fechar
          </button>
        </div>
      </div>

      <div className="bg-white text-slate-900 p-6 sm:p-8 space-y-5 text-sm">
        <div className="flex items-center justify-between border-b border-slate-300 pb-4 gap-4">
          <div className="flex items-center gap-3">
            <img src={settings.logo_data_url || "/logo.svg"} alt={settings.app_name} className="h-10 w-auto" />
            <div>
              <div className="font-bold text-base text-[#0f3b7a]">
                {settings.org_name.toUpperCase()} — {settings.app_name}
              </div>
              {settings.org_subtitle && <div className="text-xs text-slate-600">{settings.org_subtitle}</div>}
              <div className="text-xs text-slate-600 font-medium">{subtitleText}</div>
              {orgMeta && <div className="text-[11px] text-slate-600">{orgMeta}</div>}
            </div>
          </div>

          {payload.kind === "movement" ? (
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded border border-slate-300 bg-slate-50">
              {payload.item.document_code}
            </span>
          ) : (
            <span className="text-xs text-slate-600">
              Emitido em {new Date().toLocaleString("pt-BR")} por {payload.issuedBy}
            </span>
          )}
        </div>

        {payload.kind === "movement" && (
          <MovementReceiptDocument item={payload.item} events={payload.events} settings={settings} />
        )}
        {payload.kind === "movements_report" && <MovementsReportTable items={payload.items} />}
        {payload.kind === "equipments_report" && <EquipmentsReportTable items={payload.items} />}
        {payload.kind === "sector_dossier" && <SectorDossierTable movements={payload.movements} />}
        {payload.kind === "calendar_agenda" && (
          <CalendarAgendaDocument periodLabel={payload.periodLabel} events={payload.events} />
        )}
        {payload.kind === "audit_report" && (
          <AuditReportDocument items={payload.items} filterSummary={payload.filterSummary} />
        )}
      </div>
    </dialog>
  );
}
