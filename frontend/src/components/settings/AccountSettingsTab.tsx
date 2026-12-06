import { Lock, LogOut } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError } from "../../services/api";
import type { AuthUser, PageKey } from "../../types";
import {
  hasPermission,
  MODULE_PAGE_ORDER,
  PERMISSION_KEYS,
  PERMISSION_LABELS
} from "../../types/permissions";
import { OnlineOnlyNotice } from "../common/OnlineOnlyNotice";

interface AccountSettingsTabProps {
  user: AuthUser;
  online: boolean;
  defaultPage: PageKey;
  onChangeDefaultPage: (page: PageKey) => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<AuthUser>;
  onLogoutAll: () => Promise<void>;
}

export function AccountSettingsTab({
  user,
  online,
  defaultPage,
  onChangeDefaultPage,
  onChangePassword,
  onLogoutAll
}: AccountSettingsTabProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [logoutAllBusy, setLogoutAllBusy] = useState(false);

  const initials = user.full_name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  const grantedAreas = PERMISSION_KEYS.filter((k) => hasPermission(user, k));
  const allowedPages: Array<{ page: PageKey; label: string }> = [
    ...MODULE_PAGE_ORDER.filter((m) => hasPermission(user, m.permission)).map((m) => ({
      page: m.page as PageKey,
      label: PERMISSION_LABELS[m.permission]
    })),
    { page: "configuracoes", label: "Configurações" }
  ];

  const handlePasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < 8) {
      setError("A nova senha deve ter no mínimo 8 caracteres.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("A nova senha deve ser diferente da senha atual.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("A confirmação da nova senha não confere.");
      return;
    }

    setSaving(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess("Senha atualizada com sucesso.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível alterar a senha.");
    } finally {
      setSaving(false);
    }
  };

  const handleLogoutAll = async () => {
    if (!window.confirm("Encerrar sua sessão em todos os dispositivos, inclusive neste?")) return;
    setLogoutAllBusy(true);
    try {
      await onLogoutAll();
    } finally {
      setLogoutAllBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div
        className="p-4 rounded-xl border space-y-3"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
              style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
              aria-hidden="true"
            >
              {initials || "TI"}
            </div>
            <div>
              <div className="text-sm font-semibold">{user.full_name}</div>
              <div className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                @{user.username}
              </div>
            </div>
          </div>
          {user.last_login_at && (
            <div className="text-xs" style={{ color: "var(--text-muted)" }}>
              Último acesso: <strong>{new Date(user.last_login_at).toLocaleString("pt-BR")}</strong>
            </div>
          )}
        </div>

        <div className="pt-2 border-t flex flex-wrap items-center gap-1.5" style={{ borderColor: "var(--border)" }}>
          <span className="text-xs font-semibold mr-1" style={{ color: "var(--text-muted)" }}>
            Acesso:
          </span>
          {grantedAreas.length === PERMISSION_KEYS.length ? (
            <span className="tw-badge" style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}>
              Acesso total
            </span>
          ) : grantedAreas.length === 0 ? (
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              Somente configurações pessoais
            </span>
          ) : (
            grantedAreas.map((key) => (
              <span
                key={key}
                className="tw-badge"
                style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }}
              >
                {PERMISSION_LABELS[key]}
              </span>
            ))
          )}
        </div>
      </div>

      <div className="tw-card p-4 space-y-2 max-w-xl" style={{ backgroundColor: "var(--bg)" }}>
        <label htmlFor="cfg-default-page" className="tw-label">
          Página inicial ao entrar no sistema
        </label>
        <select
          id="cfg-default-page"
          value={allowedPages.some((p) => p.page === defaultPage) ? defaultPage : allowedPages[0].page}
          onChange={(e) => onChangeDefaultPage(e.target.value as PageKey)}
          className="tw-input"
        >
          {allowedPages.map((opt) => (
            <option key={opt.page} value={opt.page}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Preferência salva neste navegador.
        </p>
      </div>

      <form
        onSubmit={handlePasswordSubmit}
        className="tw-card p-4 space-y-4 max-w-xl"
        style={{ backgroundColor: "var(--bg)" }}
      >
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Alterar senha</h3>
          <p id="cfg-pass-hint" className="text-xs flex items-start gap-1.5" style={{ color: "var(--text-muted)" }}>
            <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
            <span>Mínimo de 8 caracteres.</span>
          </p>
        </div>
        {!online && <OnlineOnlyNotice text="Você está offline. Alterar senha exige conexão." />}

        <div>
          <label htmlFor="cfg-cur-pass" className="tw-label">Senha atual *</label>
          <input
            id="cfg-cur-pass"
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="tw-input"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="cfg-new-pass" className="tw-label">Nova senha *</label>
            <input
              id="cfg-new-pass"
              type="password"
              aria-describedby="cfg-pass-hint"
              autoComplete="new-password"
              minLength={8}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="tw-input"
            />
          </div>
          <div>
            <label htmlFor="cfg-confirm-pass" className="tw-label">Confirmar nova senha *</label>
            <input
              id="cfg-confirm-pass"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="tw-input"
            />
          </div>
        </div>
        {error && <div role="alert" className="text-sm" style={{ color: "var(--cin-red)" }}>{error}</div>}
        {success && <div role="status" className="text-sm" style={{ color: "var(--ok)" }}>{success}</div>}
        <button type="submit" disabled={!online || saving} className="tw-btn tw-btn-primary">
          {saving ? "Salvando..." : "Atualizar senha"}
        </button>
      </form>

      <div className="pt-4 border-t space-y-2 max-w-xl" style={{ borderColor: "var(--border)" }}>
        <h3 className="text-sm font-semibold">Sessões</h3>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Encerra sua sessão em todos os dispositivos conectados.
        </p>
        <button
          type="button"
          className="tw-btn tw-btn-danger"
          disabled={!online || logoutAllBusy}
          onClick={() => void handleLogoutAll()}
        >
          <LogOut className="w-4 h-4" aria-hidden="true" /> Sair de todos os dispositivos
        </button>
      </div>
    </div>
  );
}
