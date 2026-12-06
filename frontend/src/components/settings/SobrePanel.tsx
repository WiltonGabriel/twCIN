import { Activity, CheckCircle2, Download, ExternalLink, KeyRound, Shield, Smartphone, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import type { PwaInstallState } from "../../hooks/usePwaInstall";
import { apiRequest } from "../../services/api";
import type { AuthUser, PublicSettings } from "../../types";

interface HealthPayload {
  ok: boolean;
  status: string;
  version: string;
  uptime_s: number;
}

function formatUptime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}min`;
  return `${mins}min ${seconds % 60}s`;
}

interface SobrePanelProps {
  user: AuthUser;
  settings: PublicSettings;
  pwa: PwaInstallState;
  online: boolean;
  counts: {
    equipments: number;
    movements: number;
    sectors: number;
    categories: number;
    locations: number;
  };
}

export function SobrePanel({ user, settings, pwa, online, counts }: SobrePanelProps) {
  const appVersion = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "2.0.0";
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthPayload | null>(null);

  useEffect(() => {
    if (!online) {
      setHealth(null);
      return;
    }
    let cancelled = false;
    apiRequest<HealthPayload>("/api/health")
      .then((res) => {
        if (!cancelled) setHealth(res);
      })
      .catch(() => {
        if (!cancelled) setHealth(null);
      });
    return () => {
      cancelled = true;
    };
  }, [online]);

  const handleInstallClick = async () => {
    setInstallFeedback(null);
    const outcome = await pwa.triggerInstall();
    if (outcome === "accepted") setInstallFeedback("Instalação iniciada no dispositivo.");
    else if (outcome === "dismissed") setInstallFeedback("Instalação cancelada.");
    else setInstallFeedback("O navegador não disponibilizou o prompt automático neste momento.");
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div
        className="p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="bg-white rounded-lg p-2 border border-slate-200 shrink-0">
            <img src={settings.logo_data_url || "/logo.svg"} alt={settings.app_name} className="h-9 w-auto block" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <strong className="text-base">{settings.app_name}</strong>
              <span className="tw-badge font-mono" style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}>
                v{appVersion}
              </span>
            </div>
            <div className="text-xs" style={{ color: "var(--text-muted)" }}>
              {settings.org_name}
              {settings.org_subtitle ? ` · ${settings.org_subtitle}` : ""}
            </div>
            {(settings.org_document || settings.org_address || settings.org_contact) && (
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                {[settings.org_document, settings.org_address, settings.org_contact].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Download / Instalação PWA */}
      <section
        className="p-4 rounded-xl border space-y-2"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
        aria-labelledby="sobre-pwa-title"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div id="sobre-pwa-title" className="flex items-center gap-2 text-sm font-semibold">
              {pwa.isInstalled ? (
                <>
                  <CheckCircle2 className="w-4 h-4" style={{ color: "var(--ok)" }} aria-hidden="true" />
                  <span>Aplicativo instalado neste dispositivo</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-4 h-4" style={{ color: "var(--brand)" }} aria-hidden="true" />
                  <span>Instalar aplicativo ({settings.app_name})</span>
                </>
              )}
            </div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Instale como aplicativo no computador ou celular com suporte offline e sincronização automática.
            </p>
          </div>
          {!pwa.isInstalled && (
            <button
              type="button"
              disabled={!pwa.canInstall}
              onClick={() => void handleInstallClick()}
              className="tw-btn tw-btn-primary shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" /> Baixar / Instalar app
            </button>
          )}
        </div>
        {!pwa.isInstalled && !pwa.canInstall && (
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Se o botão não estiver ativo, acesse por HTTPS ou <code className="font-mono">localhost</code> e use o menu de instalação do navegador.
          </p>
        )}
        {installFeedback && <p role="status" className="text-xs">{installFeedback}</p>}
      </section>

      <section className="space-y-2" aria-labelledby="sobre-cache-title">
        <h3 id="sobre-cache-title" className="text-sm font-semibold">Resumo neste dispositivo</h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="tw-stat">
            <span className="tw-stat-label">Movimentações</span>
            <strong>{counts.movements}</strong>
          </div>
          <div className="tw-stat">
            <span className="tw-stat-label">Equipamentos</span>
            <strong>{counts.equipments}</strong>
          </div>
          <div className="tw-stat">
            <span className="tw-stat-label">Setores</span>
            <strong>{counts.sectors}</strong>
          </div>
          <div className="tw-stat">
            <span className="tw-stat-label">Categorias</span>
            <strong>{counts.categories}</strong>
          </div>
          <div className="tw-stat">
            <span className="tw-stat-label">Locais</span>
            <strong>{counts.locations}</strong>
          </div>
        </div>
      </section>

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
        <div className="p-3.5 rounded-xl border space-y-1" style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}>
          <dt className="text-xs" style={{ color: "var(--text-muted)" }}>Conexão</dt>
          <dd className="font-semibold flex items-center gap-1.5" style={{ color: online ? "var(--ok)" : "var(--cin-red)" }}>
            {online ? <Wifi className="w-4 h-4" aria-hidden="true" /> : <WifiOff className="w-4 h-4" aria-hidden="true" />}
            {online ? "Online" : "Offline"}
          </dd>
        </div>

        <div className="p-3.5 rounded-xl border space-y-1" style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}>
          <dt className="text-xs" style={{ color: "var(--text-muted)" }}>Saúde do servidor</dt>
          <dd className="font-semibold flex items-center gap-1.5 text-xs">
            <Activity className="w-4 h-4 shrink-0" style={{ color: health?.ok ? "var(--ok)" : "var(--text-muted)" }} aria-hidden="true" />
            {health?.ok ? (
              <span>SQLite ativo · v{health.version} ({formatUptime(health.uptime_s)})</span>
            ) : (
              <span style={{ color: "var(--text-muted)" }}>{online ? "Verificando..." : "Indisponível offline"}</span>
            )}
          </dd>
        </div>

        <div className="p-3.5 rounded-xl border space-y-1" style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}>
          <dt className="text-xs" style={{ color: "var(--text-muted)" }}>Usuário conectado</dt>
          <dd className="font-semibold flex items-center gap-1.5 text-xs">
            <Shield className="w-4 h-4 shrink-0" style={{ color: "var(--brand)" }} aria-hidden="true" />
            <span className="truncate">{user.full_name} (@{user.username})</span>
          </dd>
        </div>
      </dl>

      <div
        className="p-3.5 rounded-xl border text-xs flex items-start gap-2.5"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)", color: "var(--text-muted)" }}
      >
        <KeyRound className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--brand)" }} aria-hidden="true" />
        <div>
          <strong style={{ color: "var(--text)" }}>Recuperação de acesso do @admin:</strong> caso esqueça a senha da conta principal, defina{" "}
          <code className="font-mono">ADMIN_RESET_PASSWORD</code> no arquivo de configuração (<code className="font-mono">.env</code> /{" "}
          <code className="font-mono">twcin.env</code>) do servidor, reinicie o serviço e remova a variável após entrar.
        </div>
      </div>

      <section className="pt-4 border-t space-y-2 text-xs" style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}>
        <p>
          Aplicação web progressiva (PWA) offline-first para gestão de movimentações, inventário, agendamentos e auditoria interna de TI.
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Mantido por <strong>Wilton Gabriel</strong> e <strong>Thales Marques</strong> · Licença MIT</span>
          <a
            href="https://github.com/WiltonGabriel/twCIN"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold underline"
            style={{ color: "var(--brand)" }}
          >
            Repositório no GitHub <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </p>
      </section>
    </div>
  );
}
