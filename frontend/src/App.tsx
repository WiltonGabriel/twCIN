import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "./components/layout/AppShell";
import { MovementDetailDrawer } from "./components/movements/MovementDetailDrawer";
import { MovementFormModal, type MovementFormInitial } from "./components/movements/MovementFormModal";
import type { PdfPayload } from "./components/pdf/PdfModal";
import { useAppearancePrefs } from "./hooks/useAppearancePrefs";
import { useAuth } from "./hooks/useAuth";
import { usePwaInstall } from "./hooks/usePwaInstall";
import { useSyncData } from "./hooks/sync";
import { useTheme } from "./hooks/useTheme";
import { clearAllLocalData } from "./offline/db";
import { getPendingSyncCount } from "./offline/syncEngine";
import type { SettingsTab } from "./pages/ConfiguracoesPage";
import { ForcePasswordChangePage } from "./pages/ForcePasswordChangePage";
import { LoginPage } from "./pages/LoginPage";
import { PainelPage } from "./pages/PainelPage";
import { apiRequest } from "./services/api";
import { applyOrganizationAppearance } from "./theme/appearance";
import type { MovementItem, MovementType, PageKey } from "./types";
import { isMovementOpen, isOverdue, isScheduleOverdue } from "./types/labels";
import { canAccessPage, firstAllowedPage } from "./types/permissions";

const MovimentacoesPage = lazy(() =>
  import("./pages/MovimentacoesPage").then((m) => ({ default: m.MovimentacoesPage }))
);
const CalendarioPage = lazy(() =>
  import("./pages/CalendarioPage").then((m) => ({ default: m.CalendarioPage }))
);
const AcervoSetoresPage = lazy(() =>
  import("./pages/AcervoSetoresPage").then((m) => ({ default: m.AcervoSetoresPage }))
);
const CadastrosPage = lazy(() =>
  import("./pages/CadastrosPage").then((m) => ({ default: m.CadastrosPage }))
);
const UsuariosPage = lazy(() =>
  import("./pages/UsuariosPage").then((m) => ({ default: m.UsuariosPage }))
);
const AuditoriaPage = lazy(() =>
  import("./pages/AuditoriaPage").then((m) => ({ default: m.AuditoriaPage }))
);
const ConfiguracoesPage = lazy(() =>
  import("./pages/ConfiguracoesPage").then((m) => ({ default: m.ConfiguracoesPage }))
);
const PdfModal = lazy(() => import("./components/pdf/PdfModal").then((m) => ({ default: m.PdfModal })));
const AuditDrawer = lazy(() => import("./components/common/AuditDrawer").then((m) => ({ default: m.AuditDrawer })));

function PageFallback() {
  return (
    <div className="py-10 text-center text-sm" style={{ color: "var(--text-muted)" }}>
      Carregando...
    </div>
  );
}

export function App() {
  const {
    user,
    needsSetup,
    settings,
    setSettings,
    loading,
    setupInitial,
    login,
    changePassword,
    logout,
    setUser,
    refreshSession
  } = useAuth();
  const { preference, systemTheme, setPreference } = useTheme();
  const appearance = useAppearancePrefs();
  const pwa = usePwaInstall();

  const [activePage, setActivePage] = useState<PageKey>(() => appearance.defaultPage);
  const [settingsTarget, setSettingsTarget] = useState<{ tab: SettingsTab | undefined; key: number }>({
    tab: undefined,
    key: 0
  });
  const [formInitial, setFormInitial] = useState<MovementFormInitial | null>(null);
  const [selectedMovementUuid, setSelectedMovementUuid] = useState<string | null>(null);
  const [pdfPayload, setPdfPayload] = useState<PdfPayload | null>(null);
  const [auditTarget, setAuditTarget] = useState<{ entity: string; entityId: number; title: string } | null>(null);
  const [logoutPrompt, setLogoutPrompt] = useState<{ pendingCount: number } | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const logoutDialogRef = useRef<HTMLDialogElement>(null);
  const lastLoggedUserIdRef = useRef<number | null>(null);

  const resolvedTheme = preference === "system" ? systemTheme : preference;
  useEffect(() => {
    applyOrganizationAppearance(settings, resolvedTheme);
  }, [settings, resolvedTheme]);

  useEffect(() => {
    if (!user) {
      lastLoggedUserIdRef.current = null;
      return;
    }
    if (lastLoggedUserIdRef.current !== user.id) {
      lastLoggedUserIdRef.current = user.id;
      setActivePage(firstAllowedPage(user, appearance.defaultPage));
    } else if (!canAccessPage(user, activePage)) {
      setActivePage(firstAllowedPage(user, appearance.defaultPage));
    }
  }, [user, activePage, appearance.defaultPage]);

  useEffect(() => {
    const dialog = logoutDialogRef.current;
    if (!dialog) return;
    if (logoutPrompt && !dialog.open) dialog.showModal();
    else if (!logoutPrompt && dialog.open) dialog.close();
  }, [logoutPrompt]);

  useEffect(() => {
    const dialog = logoutDialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      dialog.returnValue = "";
      setLogoutPrompt(null);
    };
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  const readyUser = user && !user.must_change_password ? user : null;
  const syncData = useSyncData(readyUser, () => setUser(null), setSettings);

  const selectedMovement = useMemo(
    () =>
      selectedMovementUuid
        ? syncData.movements.find((m) => m.client_uuid === selectedMovementUuid) ?? null
        : null,
    [selectedMovementUuid, syncData.movements]
  );

  const navBadges = useMemo(() => {
    const now = Date.now();
    const openMovements = syncData.movements.filter((m) => isMovementOpen(m)).length;
    const scheduledAlerts = syncData.movements.filter(
      (m) => m.status === "agendado" || isOverdue(m, now) || isScheduleOverdue(m, now)
    ).length;
    return { openMovements, scheduledAlerts };
  }, [syncData.movements]);

  const navigate = (page: PageKey) => {
    if (!canAccessPage(user, page)) {
      setActivePage(firstAllowedPage(user));
      return;
    }
    if (page === "configuracoes") setSettingsTarget((s) => ({ tab: undefined, key: s.key + 1 }));
    setActivePage(page);
  };

  const openSettings = (tab: SettingsTab) => {
    setSettingsTarget((s) => ({ tab, key: s.key + 1 }));
    setActivePage("configuracoes");
  };

  const openNewMovement = (type?: MovementType) => {
    setFormInitial({ mode: "create", initialType: type });
  };

  const openScheduleForDate = (dateKey: string) => {
    setFormInitial({ mode: "create", initialScheduledDate: dateKey });
  };

  const printMovementPdf = (item: MovementItem) => {
    setPdfPayload({
      kind: "movement",
      item,
      events: syncData.eventsByMovementId.get(item.id) ?? []
    });
  };

  const requestLogout = async () => {
    const pending = user ? await getPendingSyncCount(user.id) : 0;
    setLogoutPrompt({ pendingCount: pending });
  };

  const confirmLogout = async () => {
    setLoggingOut(true);
    try {
      setLogoutPrompt(null);
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const handleLogoutAll = async () => {
    await apiRequest("/api/auth/logout-all", { method: "POST", body: JSON.stringify({}) });
    await logout();
  };

  const handleRestoreInitial = async (backupBase64: string) => {
    const res = await apiRequest<{
      restored_users: number;
      restored_equipments: number;
      restored_movements: number;
    }>("/api/backup/restore-initial", {
      method: "POST",
      body: JSON.stringify({ backup_base64: backupBase64 })
    });
    await clearAllLocalData();
    await refreshSession();
    return res;
  };

  const handleBackupRestored = async () => {
    await clearAllLocalData();
    await refreshSession();
    await syncData.syncNow();
  };

  const logoutDialog = (
    <dialog
      ref={logoutDialogRef}
      aria-labelledby="logout-confirm-title"
      className="m-auto w-[min(94vw,420px)] rounded-xl p-5 shadow-xl"
    >
      {logoutPrompt && (
        <div className="space-y-4">
          <h2 id="logout-confirm-title" className="text-base font-semibold">
            Sair da conta?
          </h2>
          {logoutPrompt.pendingCount > 0 ? (
            <div
              role="alert"
              className="px-3 py-2.5 rounded-lg border text-sm"
              style={{ backgroundColor: "var(--warn-soft)", borderColor: "var(--warn)", color: "var(--warn)" }}
            >
              Há <strong>{logoutPrompt.pendingCount}</strong> alteração(ões) feita(s) offline que ainda não chegaram ao
              servidor. Se você sair agora, elas serão perdidas neste dispositivo.
            </div>
          ) : (
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              Sua sessão será encerrada neste dispositivo e os dados em cache local serão limpos.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" autoFocus className="tw-btn" onClick={() => setLogoutPrompt(null)}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={loggingOut}
              className="tw-btn tw-btn-danger"
              onClick={() => void confirmLogout()}
            >
              {loggingOut ? "Saindo..." : "Sair da conta"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: "var(--text-muted)" }}>
        Carregando...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        needsSetup={needsSetup}
        settings={settings}
        onLogin={login}
        onSetupInitial={setupInitial}
        onRestoreInitial={handleRestoreInitial}
      />
    );
  }

  if (user.must_change_password) {
    return (
      <>
        <ForcePasswordChangePage
          user={user}
          settings={settings}
          onChangePassword={changePassword}
          onLogout={() => void requestLogout()}
        />
        {logoutDialog}
      </>
    );
  }

  const handleDeleteEquipment = async (eq: { id: number }) => {
    await apiRequest(`/api/catalogs/equipments/${eq.id}`, { method: "DELETE" });
    await syncData.syncNow();
  };

  const handleDeleteMovement = async (m: MovementItem) => {
    await apiRequest(`/api/movements/${m.id}`, { method: "DELETE" });
    if (selectedMovementUuid === m.client_uuid) {
      setSelectedMovementUuid(null);
    }
    await syncData.syncNow();
  };

  const effectivePage = canAccessPage(user, activePage) ? activePage : firstAllowedPage(user);

  return (
    <>
      <AppShell
        user={user}
        settings={settings}
        activePage={effectivePage}
        onNavigate={navigate}
        onNewMovement={() => openNewMovement()}
        onOpenAccount={() => openSettings("conta")}
        onLogout={() => void requestLogout()}
        themePreference={preference}
        onChangeTheme={setPreference}
        sidebarCollapsed={appearance.sidebarCollapsed}
        onToggleSidebar={() => appearance.setSidebarCollapsed(!appearance.sidebarCollapsed)}
        online={syncData.online}
        pendingCount={syncData.pendingCount}
        failedCount={syncData.failedOps.length}
        syncing={syncData.syncing}
        justSynced={syncData.justSynced}
        syncNotice={syncData.syncNotice}
        onClearSyncNotice={syncData.clearSyncNotice}
        onSyncNow={() => void syncData.syncNow({ manual: true })}
        onOpenSync={() => openSettings("sincronizacao")}
        badges={navBadges}
      >
        {effectivePage === "painel" && (
          <PainelPage
            equipments={syncData.equipments}
            movements={syncData.movements}
            dueAlertDays={settings.due_alert_days ?? 2}
            onNavigate={navigate}
            onNewMovement={openNewMovement}
            onSelectMovement={(m) => setSelectedMovementUuid(m.client_uuid)}
            onQuickConfirm={(m) => syncData.confirmMovement(m)}
            onQuickReturn={(m) => syncData.completeMovement(m, { outcome: "devolvido" }).then(() => undefined)}
          />
        )}

        {effectivePage === "movimentacoes" && (
          <Suspense fallback={<PageFallback />}>
            <MovimentacoesPage
              items={syncData.movements}
              equipments={syncData.equipments}
              sectors={syncData.sectors}
              online={syncData.online}
              onNewMovement={openNewMovement}
              onSelectMovement={(m) => setSelectedMovementUuid(m.client_uuid)}
              onEditMovement={(m) => setFormInitial({ mode: "edit", editingItem: m })}
              onDeleteMovement={handleDeleteMovement}
              onQuickConfirm={(m) => syncData.confirmMovement(m)}
              onQuickReturn={(m) => syncData.completeMovement(m, { outcome: "devolvido" }).then(() => undefined)}
              onPrintSingle={printMovementPdf}
              onPrintList={(list, title = "Movimentações de TI") =>
                setPdfPayload({ kind: "movements_report", title, items: list, issuedBy: user.full_name })
              }
            />
          </Suspense>
        )}

        {effectivePage === "calendario" && (
          <Suspense fallback={<PageFallback />}>
            <CalendarioPage
              movements={syncData.movements}
              onSelectMovement={(m) => setSelectedMovementUuid(m.client_uuid)}
              onScheduleForDate={openScheduleForDate}
              onPrintAgenda={({ periodLabel, events }) =>
                setPdfPayload({ kind: "calendar_agenda", periodLabel, events, issuedBy: user.full_name })
              }
            />
          </Suspense>
        )}

        {effectivePage === "inventario" && (
          <Suspense fallback={<PageFallback />}>
            <AcervoSetoresPage
              sectors={syncData.sectors}
              categories={syncData.categories}
              equipments={syncData.equipments}
              movements={syncData.movements}
              suggestions={syncData.suggestions}
              online={syncData.online}
              onSelectMovement={(m) => setSelectedMovementUuid(m.client_uuid)}
              onMoveEquipment={(eq) =>
                setFormInitial({ mode: "create", initialType: "saida", initialEquipment: eq })
              }
              onCreateEquipment={syncData.createEquipment}
              onUpdateEquipment={syncData.updateEquipment}
              onDeleteEquipment={handleDeleteEquipment}
              onCreateSector={syncData.createSector}
              onCreateCategory={syncData.createCategory}
              onOpenEquipmentAudit={(eq) =>
                setAuditTarget({ entity: "catalog_equipment", entityId: eq.id, title: eq.name })
              }
              onPrintMovement={printMovementPdf}
              onPrintEquipmentsReport={(list, title = "Catálogo de equipamentos") =>
                setPdfPayload({ kind: "equipments_report", title, items: list, issuedBy: user.full_name })
              }
              onPrintDossier={(dossier) =>
                setPdfPayload({ kind: "sector_dossier", ...dossier, issuedBy: user.full_name })
              }
            />
          </Suspense>
        )}

        {effectivePage === "cadastros" && (
          <Suspense fallback={<PageFallback />}>
            <CadastrosPage
              sectors={syncData.sectors}
              categories={syncData.categories}
              locations={syncData.locations}
              suggestions={syncData.suggestions}
              online={syncData.online}
              onCreateSector={syncData.createSector}
              onCreateCategory={syncData.createCategory}
              onRefresh={syncData.syncNow}
            />
          </Suspense>
        )}

        {effectivePage === "equipe" && (
          <Suspense fallback={<PageFallback />}>
            <UsuariosPage
              users={syncData.users}
              currentUser={user}
              online={syncData.online}
              onRefresh={syncData.syncNow}
            />
          </Suspense>
        )}

        {effectivePage === "auditoria" && (
          <Suspense fallback={<PageFallback />}>
            <AuditoriaPage
              users={syncData.users}
              online={syncData.online}
              onPrintReport={(items, filterSummary) =>
                setPdfPayload({ kind: "audit_report", items, filterSummary, issuedBy: user.full_name })
              }
            />
          </Suspense>
        )}

        {effectivePage === "configuracoes" && (
          <Suspense fallback={<PageFallback />}>
            <ConfiguracoesPage
              key={settingsTarget.key}
              initialTab={settingsTarget.tab}
              user={user}
              settings={settings}
              preference={preference}
              systemTheme={systemTheme}
              appearance={appearance}
              pwa={pwa}
              equipments={syncData.equipments}
              movements={syncData.movements}
              sectors={syncData.sectors}
              categories={syncData.categories}
              locations={syncData.locations}
              online={syncData.online}
              syncing={syncData.syncing}
              pendingCount={syncData.pendingCount}
              failedOps={syncData.failedOps}
              lastSyncedAt={syncData.lastSyncedAt}
              onSyncNow={() => void syncData.syncNow({ manual: true })}
              onResetCache={syncData.resetLocalCacheAndSync}
              onRetryFailed={syncData.retryFailed}
              onDiscardFailed={syncData.discardFailed}
              onChangeTheme={setPreference}
              onChangePassword={changePassword}
              onSettingsUpdated={(updated) => setSettings(updated)}
              onBackupRestored={handleBackupRestored}
              onLogoutAll={handleLogoutAll}
            />
          </Suspense>
        )}

        <MovementFormModal
          open={Boolean(formInitial)}
          initial={formInitial}
          equipments={syncData.equipments}
          movements={syncData.movements}
          sectors={syncData.sectors}
          locations={syncData.locations}
          suggestions={syncData.suggestions}
          loanDefaultDays={settings.loan_default_days ?? 7}
          onCreateSector={syncData.createSector}
          onCreate={async (payload) => {
            const created = await syncData.createMovement(payload);
            if (created) setSelectedMovementUuid(created.client_uuid);
            return created;
          }}
          onUpdate={syncData.updateMovement}
          onClose={() => setFormInitial(null)}
        />

        <MovementDetailDrawer
          movement={selectedMovement}
          allMovements={syncData.movements}
          localEvents={selectedMovement ? syncData.eventsByMovementId.get(selectedMovement.id) ?? [] : []}
          suggestions={syncData.suggestions}
          online={syncData.online}
          onSelectMovement={(m: MovementItem) => setSelectedMovementUuid(m.client_uuid)}
          onEdit={(m) => setFormInitial({ mode: "edit", editingItem: m })}
          onForward={(m) =>
            setFormInitial({
              mode: "create",
              initialType: m.movement_type === "entrada" ? "saida" : "transferencia",
              parentMovement: m
            })
          }
          onUpdate={syncData.updateMovement}
          onConfirm={syncData.confirmMovement}
          onComplete={syncData.completeMovement}
          onAddEvent={syncData.addMovementEvent}
          onPrint={printMovementPdf}
          onOpenAudit={(item) =>
            setAuditTarget({
              entity: "movement",
              entityId: item.id,
              title: `${item.document_code} — ${item.equipment_name}`
            })
          }
          onDelete={handleDeleteMovement}
          onClose={() => setSelectedMovementUuid(null)}
        />

        {pdfPayload && (
          <Suspense fallback={null}>
            <PdfModal payload={pdfPayload} settings={settings} onClose={() => setPdfPayload(null)} />
          </Suspense>
        )}
        {auditTarget && (
          <Suspense fallback={null}>
            <AuditDrawer target={auditTarget} onClose={() => setAuditTarget(null)} />
          </Suspense>
        )}
      </AppShell>
      {logoutDialog}
    </>
  );
}
