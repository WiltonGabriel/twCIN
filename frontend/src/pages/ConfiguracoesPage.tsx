import {
  ArrowLeft,
  Building2,
  FileDown,
  Info,
  Palette,
  RefreshCw,
  UserCircle2
} from "lucide-react";
import { useState } from "react";
import { AccountSettingsTab } from "../components/settings/AccountSettingsTab";
import { ExportPanel } from "../components/settings/ExportPanel";
import { OrganizationSettingsTab } from "../components/settings/OrganizationSettingsTab";
import { SobrePanel } from "../components/settings/SobrePanel";
import { SyncPanel } from "../components/settings/SyncPanel";
import { ThemeSettingsTab } from "../components/settings/ThemeSettingsTab";
import type { AppearancePrefsState } from "../hooks/useAppearancePrefs";
import type { PwaInstallState } from "../hooks/usePwaInstall";
import type { FailedOpEntry } from "../offline/db";
import type {
  AuthUser,
  CatalogCategory,
  CatalogEquipment,
  CatalogLocation,
  CatalogSector,
  MovementItem,
  PublicSettings,
  ThemePreference
} from "../types";
import { hasPermission, type PermissionKey } from "../types/permissions";

export type SettingsTab =
  | "conta"
  | "aparencia"
  | "instituicao"
  | "sincronizacao"
  | "backup"
  | "sobre";

interface ConfiguracoesPageProps {
  user: AuthUser;
  settings: PublicSettings;
  preference: ThemePreference;
  systemTheme: "light" | "dark";
  appearance: AppearancePrefsState;
  pwa: PwaInstallState;
  initialTab?: SettingsTab;
  equipments: CatalogEquipment[];
  movements: MovementItem[];
  sectors: CatalogSector[];
  categories: CatalogCategory[];
  locations: CatalogLocation[];
  online: boolean;
  syncing: boolean;
  pendingCount: number;
  failedOps: FailedOpEntry[];
  lastSyncedAt: string | null;
  onSyncNow: () => void;
  onResetCache: () => Promise<void>;
  onRetryFailed: (id: number, overwrite: boolean) => Promise<void>;
  onDiscardFailed: (id: number) => Promise<void>;
  onChangeTheme: (pref: ThemePreference) => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<AuthUser>;
  onSettingsUpdated: (settings: PublicSettings) => void;
  onBackupRestored: () => Promise<void>;
  onLogoutAll: () => Promise<void>;
}

const ALL_TABS: Array<{
  id: SettingsTab;
  label: string;
  hint: string;
  icon: typeof UserCircle2;
  permission?: PermissionKey;
}> = [
  { id: "conta", label: "Conta", hint: "Perfil, acessos, senha e sessões", icon: UserCircle2 },
  { id: "aparencia", label: "Aparência", hint: "Tema, cor de destaque e densidade", icon: Palette },
  { id: "instituicao", label: "Instituição", hint: "Nome, endereço, logotipo e textos de PDF", icon: Building2, permission: "instituicao" },
  { id: "sincronizacao", label: "Sincronização", hint: "Cache local e fila offline", icon: RefreshCw },
  { id: "backup", label: "Backup", hint: "Backups automáticos, CSV e .db", icon: FileDown, permission: "backup" },
  { id: "sobre", label: "Sobre", hint: "Versão, aplicativo e saúde do servidor", icon: Info }
];

export function ConfiguracoesPage({
  user,
  settings,
  preference,
  systemTheme,
  appearance,
  pwa,
  initialTab,
  equipments,
  movements,
  sectors,
  categories,
  locations,
  online,
  syncing,
  pendingCount,
  failedOps,
  lastSyncedAt,
  onSyncNow,
  onResetCache,
  onRetryFailed,
  onDiscardFailed,
  onChangeTheme,
  onChangePassword,
  onSettingsUpdated,
  onBackupRestored,
  onLogoutAll
}: ConfiguracoesPageProps) {
  const visibleTabs = ALL_TABS.filter((tab) => !tab.permission || hasPermission(user, tab.permission));
  const resolvedInitial =
    initialTab && visibleTabs.some((t) => t.id === initialTab) ? initialTab : visibleTabs[0].id;

  const [subTab, setSubTab] = useState<SettingsTab>(resolvedInitial);
  const [mobileShowSection, setMobileShowSection] = useState(Boolean(initialTab));
  const activeTab = visibleTabs.some((t) => t.id === subTab) ? subTab : visibleTabs[0].id;
  const current = visibleTabs.find((t) => t.id === activeTab)!;

  const selectTab = (id: SettingsTab) => {
    setSubTab(id);
    setMobileShowSection(true);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Configurações</h1>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Conta, aparência, dados da instituição, sincronização, backup e aplicativo
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <nav
          aria-label="Seções de configurações"
          className={`lg:col-span-3 tw-card p-2.5 space-y-1 ${mobileShowSection ? "hidden lg:block" : ""}`}
        >
          {visibleTabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge = item.id === "sincronizacao" && failedOps.length > 0 ? failedOps.length : null;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => selectTab(item.id)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left cursor-pointer transition-colors"
                style={
                  active
                    ? { backgroundColor: "var(--brand-soft)", color: "var(--brand)" }
                    : { color: "var(--text)" }
                }
              >
                <Icon className="w-4 h-4 shrink-0" style={{ color: active ? "var(--brand)" : "var(--text-muted)" }} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold leading-tight">{item.label}</span>
                  <span className="block text-[11px] truncate" style={{ color: active ? "var(--brand)" : "var(--text-muted)" }}>
                    {item.hint}
                  </span>
                </span>
                {badge && (
                  <span className="tw-badge" style={{ backgroundColor: "var(--warn-soft)", color: "var(--warn)" }}>
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <section className={`lg:col-span-9 tw-card p-5 sm:p-6 ${mobileShowSection ? "" : "hidden lg:block"}`}>
          <div key={activeTab} className="tw-page-enter space-y-6">
            <button type="button" className="tw-btn tw-btn-sm lg:hidden" onClick={() => setMobileShowSection(false)}>
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Configurações
            </button>

            <div className="border-b pb-3" style={{ borderColor: "var(--border)" }}>
              <h2 className="text-base font-semibold">{current.label}</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{current.hint}</p>
            </div>

            {activeTab === "conta" && (
              <AccountSettingsTab
                user={user}
                online={online}
                defaultPage={appearance.defaultPage}
                onChangeDefaultPage={appearance.setDefaultPage}
                onChangePassword={onChangePassword}
                onLogoutAll={onLogoutAll}
              />
            )}

            {activeTab === "aparencia" && (
              <ThemeSettingsTab
                preference={preference}
                systemTheme={systemTheme}
                onChangeTheme={onChangeTheme}
                accentPreset={appearance.accentPreset}
                onChangeAccent={appearance.setAccentPreset}
                density={appearance.density}
                onChangeDensity={appearance.setDensity}
                sidebarCollapsed={appearance.sidebarCollapsed}
                onChangeSidebarCollapsed={appearance.setSidebarCollapsed}
              />
            )}

            {activeTab === "instituicao" && (
              <OrganizationSettingsTab
                settings={settings}
                online={online}
                onSettingsUpdated={onSettingsUpdated}
              />
            )}

            {activeTab === "sincronizacao" && (
              <SyncPanel
                online={online}
                syncing={syncing}
                pendingCount={pendingCount}
                failedOps={failedOps}
                lastSyncedAt={lastSyncedAt}
                cacheCounts={{
                  movements: movements.length,
                  equipments: equipments.length,
                  sectors: sectors.length,
                  categories: categories.length,
                  locations: locations.length
                }}
                onSyncNow={onSyncNow}
                onResetCache={onResetCache}
                onRetry={onRetryFailed}
                onDiscard={onDiscardFailed}
              />
            )}

            {activeTab === "backup" && (
              <ExportPanel
                equipments={equipments}
                movements={movements}
                online={online}
                canBackup={hasPermission(user, "backup")}
                onBackupRestored={onBackupRestored}
              />
            )}

            {activeTab === "sobre" && (
              <SobrePanel
                user={user}
                settings={settings}
                pwa={pwa}
                online={online}
                counts={{
                  equipments: equipments.length,
                  movements: movements.length,
                  sectors: sectors.length,
                  categories: categories.length,
                  locations: locations.length
                }}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
