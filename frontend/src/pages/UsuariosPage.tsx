import { KeyRound, Pencil, ShieldCheck, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { OnlineOnlyNotice } from "../components/common/OnlineOnlyNotice";
import { apiRequest } from "../services/api";
import type { AuthUser, TiUser } from "../types";
import {
  DEFAULT_TECNICO_PERMISSIONS,
  FULL_PERMISSIONS,
  isPrimaryAdminUser,
  PERMISSION_GROUPS,
  PERMISSION_HINTS,
  PERMISSION_KEYS,
  PERMISSION_LABELS,
  resolveUserPermissions,
  type PermissionKey,
  type UserPermissions
} from "../types/permissions";

interface UsuariosPageProps {
  users: TiUser[];
  currentUser: AuthUser;
  online: boolean;
  onRefresh: () => Promise<void>;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "Nunca acessou";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR");
}

function PermissionCheckboxes({
  value,
  disabled,
  onChange
}: {
  value: UserPermissions;
  disabled?: boolean;
  onChange: (next: UserPermissions) => void;
}) {
  const baseId = useId();
  const toggle = (key: PermissionKey) => {
    if (disabled) return;
    onChange({ ...value, [key]: !value[key] });
  };

  return (
    <div className="space-y-3 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-bold uppercase tracking-wide" style={{ color: "var(--text)" }}>
            Acesso:
          </span>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Quem tem acesso a uma área pode visualizar e operar nela.
          </p>
        </div>
        {!disabled && (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_TECNICO_PERMISSIONS })}
              className="tw-btn tw-btn-sm"
            >
              Operação padrão
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...FULL_PERMISSIONS })}
              className="tw-btn tw-btn-sm"
            >
              Acesso total
            </button>
          </div>
        )}
      </div>

      {PERMISSION_GROUPS.map((group) => (
        <div
          key={group.title}
          className="rounded-lg border p-3 space-y-2"
          style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
        >
          <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
            {group.title}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {group.keys.map((key) => {
              const inputId = `${baseId}-${key}`;
              return (
                <label
                  key={key}
                  htmlFor={inputId}
                  className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-xs ${
                    disabled ? "opacity-75 cursor-not-allowed" : "cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                >
                  <input
                    id={inputId}
                    type="checkbox"
                    disabled={disabled}
                    checked={Boolean(value[key])}
                    onChange={() => toggle(key)}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold">{PERMISSION_LABELS[key]}</span>
                    <span className="block text-[11px] leading-tight" style={{ color: "var(--text-muted)" }}>
                      {PERMISSION_HINTS[key]}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function UsuariosPage({ users, currentUser, online, onRefresh }: UsuariosPageProps) {
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [permissions, setPermissions] = useState<UserPermissions>({ ...DEFAULT_TECNICO_PERMISSIONS });
  const [mustChangeOnFirst, setMustChangeOnFirst] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<
    (TiUser & { newPassword: string; mustChange: boolean; editPermissions: UserPermissions }) | null
  >(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<TiUser | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (editing && !d.open) d.showModal();
    else if (!editing && d.open) d.close();
  }, [editing]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const onClose = () => {
      d.returnValue = "";
      setEditing(null);
    };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  const filteredUsers = users.filter((u) => {
    if (statusFilter === "active" && u.active !== 1) return false;
    if (statusFilter === "inactive" && u.active !== 0) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return u.full_name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
  });

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await apiRequest("/api/users", {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName,
          username,
          password,
          permissions,
          must_change_password: mustChangeOnFirst
        })
      });
      setFullName("");
      setUsername("");
      setPassword("");
      setPermissions({ ...DEFAULT_TECNICO_PERMISSIONS });
      setMustChangeOnFirst(true);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao cadastrar usuário.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: TiUser) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: u.active !== 1 })
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao alterar status.");
    }
  };

  const handleRevokeSessions = async (u: TiUser) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/users/${u.id}/revoke-sessions`, {
        method: "POST",
        body: JSON.stringify({})
      });
      setNotice(`Sessões encerradas para ${u.full_name}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao encerrar sessões.");
    }
  };

  const handleEditSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    const primaryAdmin = isPrimaryAdminUser(editing.username);
    try {
      await apiRequest(`/api/users/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          full_name: editing.full_name,
          ...(primaryAdmin ? {} : { username: editing.username, permissions: editing.editPermissions }),
          must_change_password: editing.mustChange,
          ...(editing.newPassword ? { password: editing.newPassword } : {})
        })
      });
      setEditing(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar usuário.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Equipe</h1>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Cadastre integrantes e escolha exatamente quais áreas cada usuário pode acessar e editar
        </p>
      </div>

      {!online && <OnlineOnlyNotice text="Você está offline. Cadastrar ou alterar integrantes da equipe exige conexão." />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section
          className="xl:col-span-5 rounded-xl border p-5 shadow-sm space-y-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="border-b pb-3" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-base font-semibold">Novo integrante</h2>
          </div>

          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label htmlFor="u-fullname" className="block text-xs font-medium mb-1">
                Nome completo <span aria-hidden="true">*</span>
              </label>
              <input
                id="u-fullname"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="tw-input"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="u-username" className="block text-xs font-medium mb-1">
                  Usuário (login) <span aria-hidden="true">*</span>
                </label>
                <input
                  id="u-username"
                  required
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="tw-input"
                />
              </div>
              <div>
                <label htmlFor="u-password" className="block text-xs font-medium mb-1">
                  Senha inicial <span aria-hidden="true">*</span>
                </label>
                <input
                  id="u-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="tw-input"
                />
              </div>
            </div>

            <PermissionCheckboxes value={permissions} onChange={setPermissions} />

            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={mustChangeOnFirst}
                onChange={(e) => setMustChangeOnFirst(e.target.checked)}
              />
              <span>Exigir nova senha no primeiro login</span>
            </label>

            {error && (
              <div
                role="alert"
                className="px-3 py-2 rounded-lg text-sm border"
                style={{
                  backgroundColor: "var(--cin-red-soft)",
                  borderColor: "var(--cin-red)",
                  color: "var(--cin-red)"
                }}
              >
                {error}
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="px-3 py-2 rounded-lg text-sm border"
                style={{
                  backgroundColor: "var(--ok-soft)",
                  borderColor: "var(--ok)",
                  color: "var(--ok)"
                }}
              >
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={!online || saving}
              className="w-full min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
            >
              Cadastrar integrante
            </button>
          </form>
        </section>

        <section
          className="xl:col-span-7 rounded-xl border p-5 shadow-sm space-y-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-base font-semibold">Integrantes ({users.length})</h2>
            <search className="flex flex-wrap gap-2">
              <input
                type="search"
                aria-label="Filtrar integrantes"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar nome ou login..."
                className="tw-input sm:w-48"
              />
              <select
                aria-label="Filtrar situação"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                className="tw-input sm:w-32"
              >
                <option value="all">Todos</option>
                <option value="active">Ativos</option>
                <option value="inactive">Inativos</option>
              </select>
            </search>
          </div>

          <div className="space-y-2.5">
            {filteredUsers.map((u) => {
              const primaryAdmin = isPrimaryAdminUser(u.username);
              const perms = resolveUserPermissions(u);
              const grantedKeys = PERMISSION_KEYS.filter((k) => perms[k]);

              return (
                <div
                  key={u.id}
                  className="p-3.5 rounded-xl border flex flex-col gap-3"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-sm">{u.full_name}</strong>
                        <span className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                          @{u.username}
                        </span>
                        {primaryAdmin && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                            Conta principal
                          </span>
                        )}
                        <span
                          className="px-2 py-0.5 rounded text-xs font-medium"
                          style={
                            u.active === 1
                              ? { backgroundColor: "var(--ok-soft)", color: "var(--ok)" }
                              : { backgroundColor: "var(--cin-red-soft)", color: "var(--cin-red)" }
                          }
                        >
                          {u.active === 1 ? "Ativo" : "Inativo"}
                        </span>
                        {u.must_change_password === 1 && (
                          <span
                            className="px-2 py-0.5 rounded text-xs font-medium"
                            style={{ backgroundColor: "var(--warn-soft)", color: "var(--warn)" }}
                          >
                            Troca de senha pendente
                          </span>
                        )}
                      </div>
                      <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                        Último acesso: {formatDateTime(u.last_login_at)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={!online}
                        onClick={() =>
                          setEditing({
                            ...u,
                            newPassword: "",
                            mustChange: u.must_change_password === 1,
                            editPermissions: resolveUserPermissions(u)
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer disabled:opacity-50"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={!online}
                        onClick={() => void handleRevokeSessions(u)}
                        title="Encerra sessões ativas em outros dispositivos"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer disabled:opacity-50"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                        Encerrar sessões
                      </button>
                      {u.id !== currentUser.id && !primaryAdmin && (
                        <>
                          <button
                            type="button"
                            disabled={!online}
                            onClick={() => void handleToggleActive(u)}
                            className="px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer disabled:opacity-50"
                            style={{ borderColor: "var(--border)" }}
                          >
                            {u.active === 1 ? "Desativar" : "Ativar"}
                          </button>
                          <button
                            type="button"
                            disabled={!online}
                            onClick={() => {
                              setDeleteError(null);
                              setConfirmDeleteUser(u);
                            }}
                            aria-label={`Excluir ${u.full_name}`}
                            className="tw-btn tw-btn-sm tw-btn-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Excluir
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
                    <span className="text-[11px] font-semibold mr-1" style={{ color: "var(--text-muted)" }}>
                      Acesso:
                    </span>
                    {grantedKeys.length === PERMISSION_KEYS.length ? (
                      <span
                        className="tw-badge"
                        style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                      >
                        Acesso total (todas as áreas)
                      </span>
                    ) : grantedKeys.length === 0 ? (
                      <span className="tw-badge" style={{ backgroundColor: "var(--warn-soft)", color: "var(--warn)" }}>
                        Somente Conta / Aparência / Sincronização / Sobre
                      </span>
                    ) : (
                      grantedKeys.map((key) => (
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
              );
            })}
          </div>
        </section>

        <dialog ref={dialogRef} aria-labelledby="edit-user-title" className="m-auto w-[min(95vw,600px)] max-h-[90vh] overflow-auto rounded-xl p-5 shadow-xl">
          {editing && (
            <form onSubmit={handleEditSave} className="space-y-3">
              <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: "var(--border)" }}>
                <h3 id="edit-user-title" className="text-sm font-semibold">
                  Editar integrante: @{editing.username}
                </h3>
                <button type="button" aria-label="Fechar" onClick={() => setEditing(null)} className="p-1 rounded border cursor-pointer" style={{ borderColor: "var(--border)" }}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Nome completo</label>
                  <input required value={editing.full_name} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} className="tw-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Usuário (login)</label>
                  <input
                    required
                    readOnly={isPrimaryAdminUser(editing.username)}
                    value={editing.username}
                    onChange={(e) => setEditing({ ...editing, username: e.target.value })}
                    className="tw-input"
                    style={isPrimaryAdminUser(editing.username) ? { opacity: 0.7 } : undefined}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nova senha (opcional)</label>
                <input type="password" minLength={8} autoComplete="new-password" value={editing.newPassword} onChange={(e) => setEditing({ ...editing, newPassword: e.target.value })} className="tw-input" />
              </div>

              <PermissionCheckboxes
                value={editing.editPermissions}
                disabled={isPrimaryAdminUser(editing.username)}
                onChange={(next) => setEditing({ ...editing, editPermissions: next })}
              />

              <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editing.mustChange}
                  onChange={(e) => setEditing({ ...editing, mustChange: e.target.checked })}
                />
                <span>Exigir nova senha no próximo login</span>
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
                <button type="button" onClick={() => setEditing(null)} className="tw-btn">Cancelar</button>
                <button type="submit" disabled={saving} className="tw-btn tw-btn-primary">Salvar alterações</button>
              </div>
            </form>
          )}
        </dialog>

        <ConfirmDialog
          open={Boolean(confirmDeleteUser)}
          title={confirmDeleteUser ? `Excluir integrante "@${confirmDeleteUser.username}"?` : ""}
          description={
            confirmDeleteUser
              ? `A conta de ${confirmDeleteUser.full_name} será removida permanentemente. Registros de auditoria e movimentações antigas manterão o nome histórico.`
              : ""
          }
          confirmLabel="Excluir integrante"
          busy={deleteBusy}
          error={deleteError}
          onConfirm={async () => {
            if (!confirmDeleteUser) return;
            setDeleteBusy(true);
            setDeleteError(null);
            try {
              await apiRequest(`/api/users/${confirmDeleteUser.id}`, { method: "DELETE" });
              setNotice(`Integrante ${confirmDeleteUser.full_name} (@${confirmDeleteUser.username}) excluído.`);
              setConfirmDeleteUser(null);
              await onRefresh();
            } catch (err) {
              setDeleteError(err instanceof Error ? err.message : "Erro ao excluir usuário.");
            } finally {
              setDeleteBusy(false);
            }
          }}
          onCancel={() => {
            if (!deleteBusy) setConfirmDeleteUser(null);
          }}
        />
      </div>
    </div>
  );
}
