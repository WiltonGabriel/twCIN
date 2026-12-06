import {
  ArrowLeftRight,
  Building2,
  CalendarDays,
  Check,
  LayoutDashboard,
  LogOut,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Wifi,
  WifiOff
} from "lucide-react";
import type { ReactNode } from "react";
import type { AuthUser, PageKey, PublicSettings, ThemePreference } from "../../types";

interface AppShellProps {
  user: AuthUser;
  settings: PublicSettings;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  onNewMovement: () => void;
  onOpenAccount: () => void;
  onLogout: () => void;
  themePreference: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  online: boolean;
  pendingCount: number;
  failedCount: number;
  syncing: boolean;
  justSynced?: boolean;
  syncNotice: string | null;
  onClearSyncNotice: () => void;
  onSyncNow: () => void;
  onOpenSync: () => void;
  badges?: {
    openMovements?: number;
    scheduledAlerts?: number;
  };
  children: ReactNode;
}

const NAV_ITEMS: Array<{ key: PageKey; label: string; mobileLabel: string; icon: typeof LayoutDashboard }> = [
  { key: "inicio", label: "Painel", mobileLabel: "Painel", icon: LayoutDashboard },
  { key: "movimentacoes", label: "Movimentações", mobileLabel: "Movimentar", icon: ArrowLeftRight },
  { key: "calendario", label: "Calendário", mobileLabel: "Agenda", icon: CalendarDays },
  { key: "acervo", label: "Acervo & Setores", mobileLabel: "Setores", icon: Building2 },
  { key: "configuracoes", label: "Configurações", mobileLabel: "Ajustes", icon: Settings }
];

const THEME_CYCLE: ThemePreference[] = ["system", "light", "dark"];
const THEME_LABELS: Record<ThemePreference, string> = {
  system: "Tema: Sistema",
  light: "Tema: Claro",
  dark: "Tema: Escuro"
};

export function AppShell({
  user,
  settings,
  activePage,
  onNavigate,
  onNewMovement,
  onOpenAccount,
  onLogout,
  themePreference,
  onChangeTheme,
  online,
  pendingCount,
  failedCount,
  syncing,
  justSynced = false,
  syncNotice,
  onClearSyncNotice,
  onSyncNow,
  onOpenSync,
  badges,
  children
}: AppShellProps) {
  const syncLabel = !online
    ? pendingCount > 0
      ? `Offline (${pendingCount} pendente${pendingCount > 1 ? "s" : ""})`
      : "Offline"
    : syncing
      ? "Sincronizando..."
      : pendingCount > 0
        ? `Enviando (${pendingCount})`
        : failedCount > 0
          ? `${failedCount} com problema`
          : justSynced
            ? "Atualizado"
            : "Online";

  const syncColor = !online
    ? "var(--cin-red)"
    : pendingCount > 0 || failedCount > 0
      ? "var(--warn)"
      : "var(--ok)";

  const nextTheme = THEME_CYCLE[(THEME_CYCLE.indexOf(themePreference) + 1) % THEME_CYCLE.length];
  const ThemeIcon = themePreference === "light" ? Sun : themePreference === "dark" ? Moon : Monitor;

  const initials = user.full_name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Sidebar fixa no desktop */}
      <aside
        className="no-print hidden md:flex md:flex-col md:w-[236px] md:shrink-0 md:sticky md:top-0 md:h-screen border-r"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="p-4 border-b" style={{ borderColor: "var(--border)" }}>
          <a
            href="#inicio"
            draggable={false}
            onClick={(e) => {
              e.preventDefault();
              if (window.getSelection()?.toString().trim()) return;
              onNavigate("inicio");
            }}
            className="flex items-center gap-2.5 min-w-0 no-underline text-inherit"
          >
            <div className="bg-white rounded-md px-1.5 py-1 border border-slate-200 shrink-0">
              <img src={settings.logo_data_url || "/logo.svg"} alt="" draggable={false} className="h-6 w-auto block" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight truncate">{settings.app_name}</div>
              <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                {settings.org_name}
              </div>
            </div>
          </a>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={onNewMovement}
            className="tw-btn tw-btn-primary w-full justify-center"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Nova movimentação
          </button>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 px-2.5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.key;
            const Icon = item.icon;
            const badgeValue =
              item.key === "movimentacoes"
                ? badges?.openMovements
                : item.key === "calendario"
                  ? badges?.scheduledAlerts
                  : undefined;

            return (
              <button
                key={item.key}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onNavigate(item.key)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium cursor-pointer transition-colors"
                style={
                  active
                    ? { backgroundColor: "var(--brand-soft)", color: "var(--brand)" }
                    : { color: "var(--text-muted)" }
                }
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeValue !== undefined && badgeValue > 0 && (
                  <span
                    className="tw-badge tw-tabular"
                    style={{
                      backgroundColor: active ? "var(--brand)" : "var(--surface-alt)",
                      color: active ? "var(--brand-fg)" : "var(--text-muted)"
                    }}
                  >
                    {badgeValue}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t space-y-2" style={{ borderColor: "var(--border)" }}>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={failedCount > 0 ? onOpenSync : onSyncNow}
              title={failedCount > 0 ? "Ver alterações com problema" : online ? "Sincronizar agora" : "Sem conexão"}
              aria-label={`Sincronização: ${syncLabel}`}
              className="flex-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)", color: syncColor }}
            >
              {!online ? (
                <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : syncing ? (
                <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
              ) : justSynced ? (
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{syncLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTheme(nextTheme)}
              title={`${THEME_LABELS[themePreference]} (clique para alternar)`}
              aria-label={THEME_LABELS[themePreference]}
              className="p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)", color: "var(--text-muted)" }}
            >
              <ThemeIcon className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenAccount}
              title="Abrir Minha conta"
              className="flex items-center gap-2 min-w-0 rounded-lg p-1 text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
                aria-hidden="true"
              >
                {initials || "TI"}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold truncate">{user.full_name}</span>
                <span className="block text-[11px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
                  @{user.username}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Sair"
              aria-label="Sair"
              className="p-1.5 rounded-lg border cursor-pointer shrink-0"
              style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Cabeçalho compacto no celular */}
      <header
        className="no-print md:hidden sticky top-0 z-30 border-b px-3 py-2 flex items-center justify-between gap-2"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <a
          href="#inicio"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("inicio");
          }}
          className="flex items-center gap-2 min-w-0 no-underline text-inherit"
        >
          <div className="bg-white rounded px-1.5 py-0.5 border border-slate-200 shrink-0">
            <img src={settings.logo_data_url || "/logo.svg"} alt="" className="h-5 w-auto block" />
          </div>
          <span className="text-sm font-bold truncate">{settings.app_name}</span>
        </a>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={failedCount > 0 ? onOpenSync : onSyncNow}
            aria-label={`Sincronização: ${syncLabel}`}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: "var(--border)", color: syncColor }}
          >
            {!online ? (
              <WifiOff className="w-4 h-4" aria-hidden="true" />
            ) : syncing ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Wifi className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onNewMovement}
            className="tw-btn tw-btn-primary tw-btn-sm"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Registrar
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sair"
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="flex-1 min-w-0 flex flex-col">
        {syncNotice && (
          <div role="status" className="no-print max-w-7xl w-full mx-auto px-4 pt-3">
            <div
              className="px-4 py-2.5 rounded-lg border text-sm flex flex-wrap items-center justify-between gap-3"
              style={{ backgroundColor: "var(--warn-soft)", borderColor: "var(--warn)", color: "var(--warn)" }}
            >
              <span>{syncNotice}</span>
              <span className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onClearSyncNotice();
                    onOpenSync();
                  }}
                  className="text-xs font-semibold underline cursor-pointer"
                >
                  Revisar
                </button>
                <button type="button" onClick={onClearSyncNotice} className="text-xs font-semibold underline cursor-pointer">
                  Fechar
                </button>
              </span>
            </div>
          </div>
        )}

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-8">
          <div key={activePage} className="tw-page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Barra inferior no celular */}
      <nav
        aria-label="Navegação principal (celular)"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 border-t grid grid-cols-5"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {NAV_ITEMS.map((item) => {
          const active = activePage === item.key;
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onNavigate(item.key)}
              className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium cursor-pointer"
              style={{ color: active ? "var(--brand)" : "var(--text-muted)" }}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              {item.mobileLabel}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
