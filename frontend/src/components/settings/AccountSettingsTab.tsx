import { Lock, LogOut } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError } from "../../services/api";
import type { AuthUser } from "../../types";
import { OnlineOnlyNotice } from "../common/OnlineOnlyNotice";

interface AccountSettingsTabProps {
  user: AuthUser;
  online: boolean;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<AuthUser>;
  onLogoutAll: () => Promise<void>;
}

export function AccountSettingsTab({ user, online, onChangePassword, onLogoutAll }: AccountSettingsTabProps) {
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
        className="p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
      >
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
