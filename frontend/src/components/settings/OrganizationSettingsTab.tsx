import { Crop, Download, Upload } from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { apiRequest, ApiError } from "../../services/api";
import type { PublicSettings } from "../../types";
import { downloadDataUrl } from "../../utils/imageEditor";
import { ImageEditorModal } from "../common/ImageEditorModal";
import { OnlineOnlyNotice } from "../common/OnlineOnlyNotice";

interface OrganizationSettingsTabProps {
  settings: PublicSettings;
  online: boolean;
  onSettingsUpdated: (settings: PublicSettings) => void;
}

const DEFAULT_LOAN_TERM =
  "O recebedor declara estar ciente do empréstimo/entrega do equipamento descrito acima, assumindo responsabilidade pela guarda, zelo e devolução integral no prazo acordado.";
const DEFAULT_ENTRY_TERM =
  "Comprovante de recebimento do equipamento pelo Setor de TI para análise, manutenção ou custódia, mediante conferência visual no ato da entrega.";

export function OrganizationSettingsTab({ settings, online, onSettingsUpdated }: OrganizationSettingsTabProps) {
  const [appName, setAppName] = useState(settings.app_name);
  const [orgName, setOrgName] = useState(settings.org_name);
  const [orgSubtitle, setOrgSubtitle] = useState(settings.org_subtitle ?? "");
  const [orgDocument, setOrgDocument] = useState(settings.org_document ?? "");
  const [orgAddress, setOrgAddress] = useState(settings.org_address ?? "");
  const [orgContact, setOrgContact] = useState(settings.org_contact ?? "");
  const [loanTermText, setLoanTermText] = useState(settings.loan_term_text ?? DEFAULT_LOAN_TERM);
  const [entryTermText, setEntryTermText] = useState(settings.entry_term_text ?? DEFAULT_ENTRY_TERM);
  const [loanTermFooter, setLoanTermFooter] = useState(settings.loan_term_footer ?? "");
  const [loanDays, setLoanDays] = useState(String(settings.loan_default_days ?? 7));
  const [dueAlertDays, setDueAlertDays] = useState(String(settings.due_alert_days ?? 2));
  const [logoDataUrl, setLogoDataUrl] = useState(settings.logo_data_url);
  const [logoEditorSource, setLogoEditorSource] = useState<File | string | null>(null);
  const [orgSaving, setOrgSaving] = useState(false);
  const [orgMessage, setOrgMessage] = useState<string | null>(null);
  const [orgError, setOrgError] = useState<string | null>(null);

  useEffect(() => {
    setLoanDays(String(settings.loan_default_days ?? 7));
    setDueAlertDays(String(settings.due_alert_days ?? 2));
    setAppName(settings.app_name);
    setOrgName(settings.org_name);
    setOrgSubtitle(settings.org_subtitle ?? "");
    setOrgDocument(settings.org_document ?? "");
    setOrgAddress(settings.org_address ?? "");
    setOrgContact(settings.org_contact ?? "");
    setLoanTermText(settings.loan_term_text ?? DEFAULT_LOAN_TERM);
    setEntryTermText(settings.entry_term_text ?? DEFAULT_ENTRY_TERM);
    setLoanTermFooter(settings.loan_term_footer ?? "");
    setLogoDataUrl(settings.logo_data_url);
  }, [settings]);

  const handleLogoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setOrgError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLogoEditorSource(file);
  };

  const handleOrgSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setOrgError(null);
    setOrgMessage(null);
    const days = Number(loanDays);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      setOrgError("Informe um prazo padrão entre 0 e 365 dias.");
      return;
    }
    const alertDays = Number(dueAlertDays);
    if (!Number.isInteger(alertDays) || alertDays < 0 || alertDays > 30) {
      setOrgError("Informe uma antecedência de alerta entre 0 e 30 dias.");
      return;
    }
    setOrgSaving(true);
    try {
      const res = await apiRequest<{ settings: PublicSettings }>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          app_name: appName.trim(),
          org_name: orgName.trim(),
          org_subtitle: orgSubtitle.trim(),
          org_document: orgDocument.trim(),
          org_address: orgAddress.trim(),
          org_contact: orgContact.trim(),
          loan_term_text: loanTermText.trim(),
          entry_term_text: entryTermText.trim(),
          loan_term_footer: loanTermFooter.trim(),
          loan_default_days: days,
          due_alert_days: alertDays,
          logo_data_url: logoDataUrl
        })
      });
      onSettingsUpdated(res.settings);
      setOrgMessage("Configurações da instituição atualizadas.");
    } catch (err) {
      setOrgError(err instanceof ApiError ? err.message : "Erro ao salvar configurações.");
    } finally {
      setOrgSaving(false);
    }
  };

  return (
    <>
      <form onSubmit={handleOrgSubmit} className="space-y-5 max-w-3xl">
        {!online && <OnlineOnlyNotice />}

        {/* Pré-visualização ao vivo do cabeçalho dos PDFs */}
        <div
          className="p-4 rounded-xl border space-y-2"
          style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
        >
          <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
            Pré-visualização do cabeçalho nos PDFs
          </div>
          <div className="bg-white text-slate-900 rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img src={logoDataUrl || "/logo.svg"} alt="" className="h-9 w-auto block shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight truncate">{orgName || "Setor de TI"}</div>
                {orgSubtitle && <div className="text-xs text-slate-600 truncate">{orgSubtitle}</div>}
                {(orgDocument || orgAddress || orgContact) && (
                  <div className="text-[11px] text-slate-500 truncate">
                    {[orgDocument, orgAddress, orgContact].filter(Boolean).join(" · ")}
                  </div>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs font-bold text-slate-700">{appName || "twCIN"}</div>
              <div className="text-[11px] text-slate-500 font-mono">Comprovante PDF</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="org-appname" className="tw-label">Nome do sistema</label>
            <input id="org-appname" required value={appName} onChange={(e) => setAppName(e.target.value)} className="tw-input" />
          </div>
          <div>
            <label htmlFor="org-name" className="tw-label">Nome da instituição / setor</label>
            <input id="org-name" required value={orgName} onChange={(e) => setOrgName(e.target.value)} className="tw-input" />
          </div>
          <div>
            <label htmlFor="org-subtitle" className="tw-label">Unidade / subtítulo (opcional)</label>
            <input id="org-subtitle" value={orgSubtitle} onChange={(e) => setOrgSubtitle(e.target.value)} className="tw-input" />
          </div>
          <div>
            <label htmlFor="org-doc" className="tw-label">CNPJ / código (opcional)</label>
            <input id="org-doc" value={orgDocument} onChange={(e) => setOrgDocument(e.target.value)} className="tw-input" />
          </div>
          <div>
            <label htmlFor="org-address" className="tw-label">Endereço / sala da TI (opcional)</label>
            <input
              id="org-address"
              value={orgAddress}
              onChange={(e) => setOrgAddress(e.target.value)}
              placeholder="Ex.: Bloco B, Sala TI-01"
              className="tw-input"
            />
          </div>
          <div>
            <label htmlFor="org-contact" className="tw-label">Contato / ramal da TI (opcional)</label>
            <input
              id="org-contact"
              value={orgContact}
              onChange={(e) => setOrgContact(e.target.value)}
              placeholder="Ex.: Ramal 204 · ti@colegio.br"
              className="tw-input"
            />
          </div>
          <div>
            <label htmlFor="rule-days" className="tw-label">Prazo padrão de empréstimo (dias)</label>
            <input
              id="rule-days"
              type="number"
              min={0}
              max={365}
              required
              value={loanDays}
              onChange={(e) => setLoanDays(e.target.value)}
              className="tw-input"
            />
          </div>
          <div>
            <label htmlFor="rule-alert-days" className="tw-label">Antecedência de alerta de devolução (dias)</label>
            <input
              id="rule-alert-days"
              type="number"
              min={0}
              max={30}
              required
              value={dueAlertDays}
              onChange={(e) => setDueAlertDays(e.target.value)}
              className="tw-input"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="org-loan-term" className="tw-label">Texto do termo de saída / empréstimo no PDF</label>
            <textarea
              id="org-loan-term"
              value={loanTermText}
              onChange={(e) => setLoanTermText(e.target.value)}
              className="tw-textarea"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="org-entry-term" className="tw-label">Texto do comprovante de entrada / recebimento no PDF</label>
            <textarea
              id="org-entry-term"
              value={entryTermText}
              onChange={(e) => setEntryTermText(e.target.value)}
              className="tw-textarea"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="org-term-footer" className="tw-label">Observação extra no rodapé dos PDFs (opcional)</label>
            <textarea id="org-term-footer" value={loanTermFooter} onChange={(e) => setLoanTermFooter(e.target.value)} className="tw-textarea" />
          </div>
        </div>

        <div className="p-4 rounded-xl border space-y-3" style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}>
          <div className="text-xs font-semibold">Logotipo institucional</div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="bg-white rounded-lg p-2 border border-slate-200">
              <img src={logoDataUrl || "/logo.svg"} alt={appName} className="h-9 w-auto block" />
            </div>
            <label className="tw-btn cursor-pointer">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Enviar e recortar</span>
              <input type="file" accept="image/*" onChange={handleLogoFileChange} className="sr-only" />
            </label>
            {logoDataUrl && (
              <>
                <button type="button" onClick={() => setLogoEditorSource(logoDataUrl)} className="tw-btn">
                  <Crop className="w-3.5 h-3.5" aria-hidden="true" /> Recortar
                </button>
                <button type="button" onClick={() => downloadDataUrl(logoDataUrl, "logo-organizacao")} className="tw-btn">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" /> Baixar
                </button>
                <button type="button" onClick={() => setLogoDataUrl("")} className="tw-btn tw-btn-danger">
                  Remover
                </button>
              </>
            )}
          </div>
        </div>

        {orgError && <div role="alert" className="text-sm" style={{ color: "var(--cin-red)" }}>{orgError}</div>}
        {orgMessage && <div role="status" className="text-sm" style={{ color: "var(--ok)" }}>{orgMessage}</div>}
        <button type="submit" disabled={!online || orgSaving} className="tw-btn tw-btn-primary">
          {orgSaving ? "Salvando..." : "Salvar configurações"}
        </button>
      </form>

      <ImageEditorModal
        source={logoEditorSource}
        mode="logo"
        maxDimension={512}
        maxDataUrlLength={740_000}
        defaultFilename="logo-organizacao"
        onCancel={() => setLogoEditorSource(null)}
        onApply={(dataUrl) => {
          setLogoDataUrl(dataUrl);
          setLogoEditorSource(null);
        }}
      />
    </>
  );
}
