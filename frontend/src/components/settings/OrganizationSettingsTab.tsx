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

export function OrganizationSettingsTab({ settings, online, onSettingsUpdated }: OrganizationSettingsTabProps) {
  const [appName, setAppName] = useState(settings.app_name);
  const [orgName, setOrgName] = useState(settings.org_name);
  const [orgSubtitle, setOrgSubtitle] = useState(settings.org_subtitle ?? "");
  const [orgDocument, setOrgDocument] = useState(settings.org_document ?? "");
  const [orgContact, setOrgContact] = useState(settings.org_contact ?? "");
  const [loanTermFooter, setLoanTermFooter] = useState(settings.loan_term_footer ?? "");
  const [loanDays, setLoanDays] = useState(String(settings.loan_default_days ?? 7));
  const [logoDataUrl, setLogoDataUrl] = useState(settings.logo_data_url);
  const [logoEditorSource, setLogoEditorSource] = useState<File | string | null>(null);
  const [orgSaving, setOrgSaving] = useState(false);
  const [orgMessage, setOrgMessage] = useState<string | null>(null);
  const [orgError, setOrgError] = useState<string | null>(null);

  useEffect(() => {
    setLoanDays(String(settings.loan_default_days ?? 7));
    setAppName(settings.app_name);
    setOrgName(settings.org_name);
    setOrgSubtitle(settings.org_subtitle ?? "");
    setOrgDocument(settings.org_document ?? "");
    setOrgContact(settings.org_contact ?? "");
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
    setOrgSaving(true);
    try {
      const res = await apiRequest<{ settings: PublicSettings }>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          app_name: appName.trim(),
          org_name: orgName.trim(),
          org_subtitle: orgSubtitle.trim(),
          org_document: orgDocument.trim(),
          org_contact: orgContact.trim(),
          loan_term_footer: loanTermFooter.trim(),
          loan_default_days: days,
          logo_data_url: logoDataUrl
        })
      });
      onSettingsUpdated(res.settings);
      setOrgMessage("Configurações da organização e regras atualizadas.");
    } catch (err) {
      setOrgError(err instanceof ApiError ? err.message : "Erro ao salvar configurações.");
    } finally {
      setOrgSaving(false);
    }
  };

  return (
    <>
      <form onSubmit={handleOrgSubmit} className="space-y-5 max-w-2xl">
        {!online && <OnlineOnlyNotice />}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="org-appname" className="tw-label">Nome do sistema</label>
            <input id="org-appname" required value={appName} onChange={(e) => setAppName(e.target.value)} className="tw-input" />
          </div>
          <div>
            <label htmlFor="org-name" className="tw-label">Nome da organização / setor</label>
            <input id="org-name" required value={orgName} onChange={(e) => setOrgName(e.target.value)} className="tw-input" />
          </div>
          <div>
            <label htmlFor="org-subtitle" className="tw-label">Unidade / subtítulo (opcional)</label>
            <input id="org-subtitle" value={orgSubtitle} onChange={(e) => setOrgSubtitle(e.target.value)} className="tw-input" />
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
            <label htmlFor="org-doc" className="tw-label">CNPJ / código (opcional)</label>
            <input id="org-doc" value={orgDocument} onChange={(e) => setOrgDocument(e.target.value)} className="tw-input" />
          </div>
          <div>
            <label htmlFor="org-contact" className="tw-label">Contato / ramal do TI (opcional)</label>
            <input id="org-contact" value={orgContact} onChange={(e) => setOrgContact(e.target.value)} className="tw-input" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="org-term" className="tw-label">Rodapé dos comprovantes em PDF (opcional)</label>
            <textarea id="org-term" value={loanTermFooter} onChange={(e) => setLoanTermFooter(e.target.value)} className="tw-textarea" />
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
