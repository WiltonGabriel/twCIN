import {
  ArrowLeftRight,
  Boxes,
  CalendarDays,
  Check,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Users,
  Wifi,
  WifiOff,
  X
} from "lucide-react";
import { useState, type ReactNode } from "react";
import type { AuthUser, PageKey, PublicSettings, ThemePreference } from "../../types";
import { canAccessPage, firstAllowedPage, hasAnyPermission } from "../../types/permissions";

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
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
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
  { key: "painel", label: "Painel", mobileLabel: "Painel", icon: LayoutDashboard },
  { key: "movimentacoes", label: "Movimentações", mobileLabel: "Movimentar", icon: ArrowLeftRight },
  { key: "calendario", label: "Calendário", mobileLabel: "Agenda", icon: CalendarDays },
  { key: "inventario", label: "Inventário", mobileLabel: "Inventário", icon: Boxes },
  { key: "cadastros", label: "Cadastros", mobileLabel: "Cadastros", icon: FolderKanban },
  { key: "equipe", label: "Equipe", mobileLabel: "Equipe", icon: Users },
  { key: "auditoria", label: "Auditoria", mobileLabel: "Auditoria", icon: ListChecks },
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
  sidebarCollapsed,
  onToggleSidebar,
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
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter((item) => canAccessPage(user, item.key));
  const primaryMobileItems = visibleNavItems.length > 4 ? visibleNavItems.slice(0, 3) : visibleNavItems;
  const overflowMobileItems = visibleNavItems.length > 4 ? visibleNavItems.slice(3) : [];
  const homePage = firstAllowedPage(user);
  const canCreateMovement = hasAnyPermission(user, ["movimentacoes", "painel", "calendario"]);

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

  const handleMobileNavigate = (page: PageKey) => {
    setMobileMoreOpen(false);
    onNavigate(page);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Sidebar fixa e retrátil no desktop */}
      <aside
        className={`no-print hidden md:flex md:flex-col md:shrink-0 md:sticky md:top-0 md:h-screen border-r transition-[width] duration-150 ${
          sidebarCollapsed ? "md:w-[72px]" : "md:w-[236px]"
        }`}
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div
          className={`border-b flex items-center gap-2 ${sidebarCollapsed ? "p-2.5 flex-col justify-center" : "p-3.5 justify-between"}`}
          style={{ borderColor: "var(--border)" }}
        >
          <a
            href={`#${homePage}`}
            draggable={false}
            title={sidebarCollapsed ? `${settings.app_name} — ${settings.org_name}` : undefined}
            onClick={(e) => {
              e.preventDefault();
              if (window.getSelection()?.toString().trim()) return;
              onNavigate(homePage);
            }}
            className={`flex items-center gap-2.5 min-w-0 no-underline text-inherit ${sidebarCollapsed ? "justify-center" : ""}`}
          >
            <div className="bg-white rounded-md px-1.5 py-1 border border-slate-200 shrink-0">
              <img src={settings.logo_data_url || "/logo.svg"} alt="" draggable={false} className="h-6 w-auto block" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight truncate">{settings.app_name}</div>
                <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                  {settings.org_name}
                </div>
              </div>
            )}
          </a>
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarCollapsed ? "Expandir barra lateral" : "Recolher barra lateral"}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? "Expandir barra lateral" : "Recolher barra lateral"}
            className="p-1.5 rounded-lg border cursor-pointer shrink-0 hover:bg-black/5 dark:hover:bg-white/5"
            style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {canCreateMovement && (
          <div className={sidebarCollapsed ? "p-2.5 flex justify-center" : "p-3"}>
            <button
              type="button"
              onClick={onNewMovement}
              title={sidebarCollapsed ? "Nova movimentação" : undefined}
              aria-label={sidebarCollapsed ? "Nova movimentação" : undefined}
              className={`tw-btn tw-btn-primary justify-center ${sidebarCollapsed ? "w-11 h-10 px-0" : "w-full"}`}
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span>Nova movimentação</span>}
            </button>
          </div>
        )}

        <nav aria-label="Navegação principal" className="flex-1 px-2.5 py-1 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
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
                data-nav-key={item.key}
                aria-current={active ? "page" : undefined}
                aria-label={sidebarCollapsed ? item.label : undefined}
                title={sidebarCollapsed ? (badgeValue ? `${item.label} (${badgeValue})` : item.label) : undefined}
                onClick={() => onNavigate(item.key)}
                className={`relative w-full flex items-center rounded-lg text-sm font-medium cursor-pointer transition-colors ${
                  sidebarCollapsed ? "justify-center p-2.5" : "justify-between gap-2 px-3 py-2"
                }`}
                style={
                  active
                    ? { backgroundColor: "var(--brand-soft)", color: "var(--brand)" }
                    : { color: "var(--text-muted)" }
                }
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && badgeValue !== undefined && badgeValue > 0 && (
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
                {sidebarCollapsed && badgeValue !== undefined && badgeValue > 0 && (
                  <span
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full"
                    style={{ backgroundColor: "var(--brand)" }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-2.5 border-t space-y-2" style={{ borderColor: "var(--border)" }}>
          <div className={`flex items-center gap-1.5 ${sidebarCollapsed ? "flex-col" : ""}`}>
            <button
              type="button"
              onClick={failedCount > 0 ? onOpenSync : onSyncNow}
              title={
                failedCount > 0
                  ? `${syncLabel} — Ver alterações com problema`
                  : online
                    ? `${syncLabel} — Sincronizar agora`
                    : syncLabel
              }
              aria-label={sidebarCollapsed ? `Sincronização: ${syncLabel}` : undefined}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                sidebarCollapsed ? "w-10 h-9 px-0" : "flex-1 px-2.5 py-1.5 justify-start"
              }`}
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
              {!sidebarCollapsed && <span className="truncate">{syncLabel}</span>}
            </button>

            <button
              type="button"
              onClick={() => onChangeTheme(nextTheme)}
              title={`${THEME_LABELS[themePreference]} (clique para alternar)`}
              aria-label={THEME_LABELS[themePreference]}
              className={`rounded-lg border cursor-pointer flex items-center justify-center ${
                sidebarCollapsed ? "w-10 h-9" : "p-1.5"
              }`}
              style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)", color: "var(--text-muted)" }}
            >
              <ThemeIcon className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className={`flex items-center pt-1 ${sidebarCollapsed ? "flex-col gap-1.5" : "justify-between gap-2"}`}>
            <button
              type="button"
              onClick={onOpenAccount}
              title={`Minha conta: ${user.full_name} (@${user.username})`}
              aria-label={sidebarCollapsed ? `Minha conta: ${user.full_name}` : undefined}
              className={`flex items-center gap-2 min-w-0 rounded-lg p-1 text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 ${
                sidebarCollapsed ? "justify-center" : ""
              }`}
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
                aria-hidden="true"
              >
                {initials || "TI"}
              </span>
              {!sidebarCollapsed && (
                <span className="min-w-0">
                  <span className="block text-xs font-semibold truncate">{user.full_name}</span>
                  <span className="block text-[11px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
                    @{user.username}
                  </span>
                </span>
              )}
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
          href={`#${homePage}`}
          onClick={(e) => {
            e.preventDefault();
            handleMobileNavigate(homePage);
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
          {canCreateMovement && (
            <button
              type="button"
              onClick={onNewMovement}
              className="tw-btn tw-btn-primary tw-btn-sm"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Registrar
            </button>
          )}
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

      {/* Menu expandido ("Mais") no celular */}
      {mobileMoreOpen && overflowMobileItems.length > 0 && (
        <div
          className="no-print md:hidden fixed inset-x-0 bottom-[57px] z-30 border-t p-3 shadow-xl space-y-2"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          role="region"
          aria-label="Mais áreas do sistema"
        >
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              Mais opções
            </span>
            <button
              type="button"
              onClick={() => setMobileMoreOpen(false)}
              aria-label="Fechar menu Mais"
              className="p-1 rounded border cursor-pointer"
              style={{ borderColor: "var(--border)" }}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {overflowMobileItems.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleMobileNavigate(item.key)}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold cursor-pointer text-left"
                  style={
                    active
                      ? { backgroundColor: "var(--brand-soft)", borderColor: "var(--brand)", color: "var(--brand)" }
                      : { backgroundColor: "var(--bg)", borderColor: "var(--border)", color: "var(--text)" }
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Barra inferior no celular */}
      <nav
        aria-label="Navegação principal (celular)"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 border-t grid"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          paddingBottom: "env(safe-area-inset-bottom)",
          gridTemplateColumns: `repeat(${primaryMobileItems.length + (overflowMobileItems.length > 0 ? 1 : 0)}, minmax(0, 1fr))`
        }}
      >
        {primaryMobileItems.map((item) => {
          const active = activePage === item.key;
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => handleMobileNavigate(item.key)}
              className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium cursor-pointer"
              style={{ color: active ? "var(--brand)" : "var(--text-muted)" }}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              {item.mobileLabel}
            </button>
          );
        })}
        {overflowMobileItems.length > 0 && (
          <button
            type="button"
            aria-expanded={mobileMoreOpen}
            onClick={() => setMobileMoreOpen((v) => !v)}
            className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium cursor-pointer"
            style={{
              color:
                mobileMoreOpen || overflowMobileItems.some((item) => item.key === activePage)
                  ? "var(--brand)"
                  : "var(--text-muted)"
            }}
          >
            <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
            Mais
          </button>
        )}
      </nav>
    </div>
  );
}
