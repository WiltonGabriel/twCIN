import {
  ArrowLeft,
  Building2,
  FileDown,
  Info,
  ListChecks,
  MapPin,
  Palette,
  RefreshCw,
  Smartphone,
  UserCircle2,
  Users
} from "lucide-react";
import { useState } from "react";
import { AccountSettingsTab } from "../components/settings/AccountSettingsTab";
import { AppInstallSettingsTab } from "../components/settings/AppInstallSettingsTab";
import { AuditPanel } from "../components/settings/AuditPanel";
import { CadastrosPanel } from "../components/settings/CadastrosPanel";
import { ExportPanel } from "../components/settings/ExportPanel";
import { OrganizationSettingsTab } from "../components/settings/OrganizationSettingsTab";
import { SobrePanel } from "../components/settings/SobrePanel";
import { SyncPanel } from "../components/settings/SyncPanel";
import { ThemeSettingsTab } from "../components/settings/ThemeSettingsTab";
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
  SuggestionsPayload,
  ThemePreference,
  TiUser
} from "../types";
import { UsuariosPage } from "./UsuariosPage";

export type SettingsTab =
  | "conta"
  | "preferencias"
  | "organizacao"
  | "cadastros"
  | "equipe"
  | "sincronizacao"
  | "auditoria"
  | "exportar"
  | "aplicativo"
  | "sobre";

interface ConfiguracoesPageProps {
  user: AuthUser;
  settings: PublicSettings;
  preference: ThemePreference;
  systemTheme: "light" | "dark";
  pwa: PwaInstallState;
  initialTab?: SettingsTab;
  users: TiUser[];
  equipments: CatalogEquipment[];
  movements: MovementItem[];
  sectors: CatalogSector[];
  categories: CatalogCategory[];
  locations: CatalogLocation[];
  suggestions: SuggestionsPayload;
  online: boolean;
  syncing: boolean;
  pendingCount: number;
  failedOps: FailedOpEntry[];
  onSyncNow: () => void;
  onRetryFailed: (id: number, overwrite: boolean) => Promise<void>;
  onDiscardFailed: (id: number) => Promise<void>;
  onCreateSector: (payload: { name: string; is_default?: boolean }) => Promise<CatalogSector>;
  onCreateCategory: (payload: { name: string; is_default?: boolean }) => Promise<CatalogCategory>;
  onRefresh: () => Promise<void>;
  onChangeTheme: (pref: ThemePreference) => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<AuthUser>;
  onSettingsUpdated: (settings: PublicSettings) => void;
  onBackupRestored: () => Promise<void>;
  onLogoutAll: () => Promise<void>;
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: SettingsTab; label: string; hint: string; icon: typeof UserCircle2 }>;
}> = [
  {
    label: "Pessoal",
    items: [
      { id: "conta", label: "Minha conta", hint: "Perfil, senha e sessões", icon: UserCircle2 },
      { id: "preferencias", label: "Tema", hint: "Claro, escuro ou sistema", icon: Palette }
    ]
  },
  {
    label: "Operação & TI",
    items: [
      { id: "cadastros", label: "Setores, Categorias e Locais", hint: "Departamentos, categorias e salas", icon: MapPin },
      { id: "organizacao", label: "Organização e Regras", hint: "Nome, logo e prazo padrão", icon: Building2 },
      { id: "equipe", label: "Equipe de TI", hint: "Contas da equipe", icon: Users }
    ]
  },
  {
    label: "Dados",
    items: [
      { id: "sincronizacao", label: "Sincronização", hint: "Pendências offline", icon: RefreshCw },
      { id: "auditoria", label: "Auditoria", hint: "Registro de alterações", icon: ListChecks },
      { id: "exportar", label: "Exportar e backup", hint: "CSV e cópia do banco", icon: FileDown },
      { id: "aplicativo", label: "Aplicativo", hint: "Instalar PWA", icon: Smartphone },
      { id: "sobre", label: "Sobre", hint: "Versão e resumo", icon: Info }
    ]
  }
];

const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items);

export function ConfiguracoesPage({
  user,
  settings,
  preference,
  systemTheme,
  pwa,
  initialTab,
  users,
  equipments,
  movements,
  sectors,
  categories,
  locations,
  suggestions,
  online,
  syncing,
  pendingCount,
  failedOps,
  onSyncNow,
  onRetryFailed,
  onDiscardFailed,
  onCreateSector,
  onCreateCategory,
  onRefresh,
  onChangeTheme,
  onChangePassword,
  onSettingsUpdated,
  onBackupRestored,
  onLogoutAll
}: ConfiguracoesPageProps) {
  const [subTab, setSubTab] = useState<SettingsTab>(initialTab ?? "conta");
  const [mobileShowSection, setMobileShowSection] = useState(Boolean(initialTab));
  const current = ALL_NAV.find((n) => n.id === subTab)!;

  const selectTab = (id: SettingsTab) => {
    setSubTab(id);
    setMobileShowSection(true);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Configurações</h1>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Conta, equipe de TI, setores/locais, regras operacionais, sincronização e backup
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <nav
          aria-label="Seções de configurações"
          className={`lg:col-span-3 tw-card p-2.5 space-y-3 ${mobileShowSection ? "hidden lg:block" : ""}`}
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-3 pt-1 text-[11px] font-bold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                {group.label}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = subTab === item.id;
                const badge = item.id === "sincronizacao" && failedOps.length > 0 ? failedOps.length : null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => selectTab(item.id)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg text-left flex items-center gap-2.5 border cursor-pointer"
                    style={
                      active
                        ? { backgroundColor: "var(--brand-soft)", borderColor: "var(--brand)", color: "var(--brand)" }
                        : { backgroundColor: "transparent", borderColor: "transparent", color: "var(--text)" }
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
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
            </div>
          ))}
        </nav>

        <section className={`lg:col-span-9 tw-card p-5 sm:p-6 ${mobileShowSection ? "" : "hidden lg:block"}`}>
          <div key={subTab} className="tw-page-enter space-y-6">
            <button type="button" className="tw-btn tw-btn-sm lg:hidden" onClick={() => setMobileShowSection(false)}>
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Configurações
            </button>

            <div className="border-b pb-3" style={{ borderColor: "var(--border)" }}>
              <h2 className="text-base font-semibold">{current.label}</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{current.hint}</p>
            </div>

            {subTab === "cadastros" && (
              <CadastrosPanel
                sectors={sectors}
                categories={categories}
                locations={locations}
                suggestions={suggestions}
                online={online}
                onCreateSector={onCreateSector}
                onCreateCategory={onCreateCategory}
                onRefresh={onRefresh}
              />
            )}

            {subTab === "equipe" && (
              <UsuariosPage users={users} currentUser={user} online={online} onRefresh={onRefresh} />
            )}

            {subTab === "sincronizacao" && (
              <SyncPanel
                online={online}
                syncing={syncing}
                pendingCount={pendingCount}
                failedOps={failedOps}
                onSyncNow={onSyncNow}
                onRetry={onRetryFailed}
                onDiscard={onDiscardFailed}
              />
            )}

            {subTab === "auditoria" && <AuditPanel users={users} online={online} />}

            {subTab === "exportar" && (
              <ExportPanel
                equipments={equipments}
                movements={movements}
                online={online}
                canBackup
                onBackupRestored={onBackupRestored}
              />
            )}

            {subTab === "sobre" && (
              <SobrePanel
                user={user}
                settings={settings}
                online={online}
                counts={{
                  equipments: equipments.length,
                  movements: movements.length,
                  sectors: sectors.length,
                  locations: locations.length
                }}
              />
            )}

            {subTab === "conta" && (
              <AccountSettingsTab
                user={user}
                online={online}
                onChangePassword={onChangePassword}
                onLogoutAll={onLogoutAll}
              />
            )}

            {subTab === "organizacao" && (
              <OrganizationSettingsTab
                settings={settings}
                online={online}
                onSettingsUpdated={onSettingsUpdated}
              />
            )}

            {subTab === "preferencias" && (
              <ThemeSettingsTab
                preference={preference}
                systemTheme={systemTheme}
                onChangeTheme={onChangeTheme}
              />
            )}

            {subTab === "aplicativo" && (
              <AppInstallSettingsTab appName={settings.app_name} pwa={pwa} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
