import { CheckCircle2, Download, Smartphone } from "lucide-react";
import { useState } from "react";
import type { PwaInstallState } from "../../hooks/usePwaInstall";

interface AppInstallSettingsTabProps {
  appName: string;
  pwa: PwaInstallState;
}

export function AppInstallSettingsTab({ appName, pwa }: AppInstallSettingsTabProps) {
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);

  const handleInstallClick = async () => {
    setInstallFeedback(null);
    const outcome = await pwa.triggerInstall();
    if (outcome === "accepted") setInstallFeedback("Instalação iniciada no dispositivo.");
    else if (outcome === "dismissed") setInstallFeedback("Instalação cancelada.");
    else setInstallFeedback("O navegador não disponibilizou o prompt automático neste momento.");
  };

  return (
    <div className="space-y-4">
      <div
        className="p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold">
            {pwa.isInstalled ? (
              <>
                <CheckCircle2 className="w-4 h-4" style={{ color: "var(--ok)" }} aria-hidden="true" />
                <span>Aplicativo instalado neste dispositivo</span>
              </>
            ) : (
              <>
                <Smartphone className="w-4 h-4" style={{ color: "var(--brand)" }} aria-hidden="true" />
                <span>Instalar {appName}</span>
              </>
            )}
          </div>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Funciona offline com sincronização automática ao reconectar.
          </p>
        </div>
        {!pwa.isInstalled && (
          <button
            type="button"
            disabled={!pwa.canInstall}
            onClick={() => void handleInstallClick()}
            className="tw-btn tw-btn-primary"
          >
            <Download className="w-4 h-4" aria-hidden="true" /> Instalar
          </button>
        )}
      </div>
      {installFeedback && <p role="status" className="text-sm">{installFeedback}</p>}
    </div>
  );
}
