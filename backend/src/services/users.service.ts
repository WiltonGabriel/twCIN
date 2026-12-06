import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "../db/connection.js";
import { writeAuditLog } from "../security/audit.js";
import type { AuthUser, UserRole } from "../security/auth.js";
import { hashPassword } from "../security/password.js";
import {
  clonePermissions,
  DEFAULT_TECNICO_PERMISSIONS,
  FULL_PERMISSIONS,
  isPrimaryAdminUser,
  mergePermissions,
  parseUserPermissions,
  PERMISSION_KEYS,
  serializeUserPermissions,
  type UserPermissions
} from "../security/permissions.js";
import { BadRequestError, ConflictError, NotFoundError } from "./errors.js";

export interface PublicUserRow {
  id: number;
  full_name: string;
  username: string;
  role: UserRole;
  permissions: UserPermissions;
  active: number;
  must_change_password: number;
  last_login_at: string | null;
  password_changed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface RawUserRow {
  id: number;
  full_name: string;
  username: string;
  role: string;
  permissions_json: string | null;
  active: number;
  must_change_password: number;
  last_login_at: string | null;
  password_changed_at: string | null;
  created_at: string;
  updated_at: string;
}

const PUBLIC_USER_COLUMNS =
  "id, full_name, username, role, permissions_json, active, must_change_password, last_login_at, password_changed_at, created_at, updated_at";

function toPublicUser(row: RawUserRow): PublicUserRow {
  const role: UserRole = row.role === "tecnico" ? "tecnico" : "admin";
  return {
    id: row.id,
    full_name: row.full_name,
    username: row.username,
    role,
    permissions: parseUserPermissions(row.permissions_json, role, row.username),
    active: row.active,
    must_change_password: row.must_change_password,
    last_login_at: row.last_login_at,
    password_changed_at: row.password_changed_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function hasSamePermissions(a: UserPermissions, b: UserPermissions): boolean {
  return PERMISSION_KEYS.every((key) => a[key] === b[key]);
}

function deriveRoleFromPermissions(perms: UserPermissions, explicitRole?: UserRole): UserRole {
  if (explicitRole) return explicitRole;
  return perms.equipe || perms.instituicao || perms.backup ? "admin" : "tecnico";
}

export function listUsers(db: DatabaseSync): PublicUserRow[] {
  const rows = db
    .prepare(`SELECT ${PUBLIC_USER_COLUMNS} FROM users ORDER BY active DESC, full_name ASC`)
    .all() as unknown as RawUserRow[];
  return rows.map(toPublicUser);
}

export function createUser(
  db: DatabaseSync,
  input: {
    full_name: string;
    username: string;
    password: string;
    role?: UserRole;
    permissions?: Partial<UserPermissions>;
    must_change_password?: boolean;
  },
  actor: AuthUser,
  ipAddress: string
): PublicUserRow {
  const normalizedUsername = input.username.trim().toLowerCase();
  const dup = db.prepare("SELECT id FROM users WHERE LOWER(username) = ?").get(normalizedUsername);
  if (dup) {
    throw new ConflictError("Este login já está em uso.");
  }

  let permissions: UserPermissions;
  if (isPrimaryAdminUser(normalizedUsername)) {
    permissions = clonePermissions(FULL_PERMISSIONS);
  } else if (input.permissions) {
    const base = input.role === "admin" ? FULL_PERMISSIONS : DEFAULT_TECNICO_PERMISSIONS;
    permissions = mergePermissions(base, input.permissions);
  } else {
    permissions = clonePermissions(input.role === "tecnico" ? DEFAULT_TECNICO_PERMISSIONS : FULL_PERMISSIONS);
  }

  const role: UserRole = isPrimaryAdminUser(normalizedUsername)
    ? "admin"
    : deriveRoleFromPermissions(permissions, input.role);
  const mustChange = input.must_change_password ?? true;
  const now = new Date().toISOString();

  return withTransaction(db, () => {
    const info = db.prepare(`
      INSERT INTO users (
        full_name, username, password_hash, active, role, permissions_json, must_change_password, token_version, created_at, updated_at
      ) VALUES (?, ?, ?, 1, ?, ?, ?, 1, ?, ?)
    `).run(
      input.full_name.trim(),
      normalizedUsername,
      hashPassword(input.password),
      role,
      serializeUserPermissions(permissions),
      mustChange ? 1 : 0,
      now,
      now
    );

    const raw = db
      .prepare(`SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE id = ?`)
      .get(Number(info.lastInsertRowid)) as unknown as RawUserRow;
    const created = toPublicUser(raw);

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "CREATE",
      entity: "user",
      entityId: created.id,
      summary: `Usuário criado: ${created.full_name} (@${created.username})`,
      after: created,
      ipAddress
    });

    return created;
  });
}

export function updateUser(
  db: DatabaseSync,
  id: number,
  input: {
    full_name?: string;
    username?: string;
    password?: string;
    role?: UserRole;
    permissions?: Partial<UserPermissions>;
    active?: boolean;
    must_change_password?: boolean;
  },
  actor: AuthUser,
  ipAddress: string
): PublicUserRow {
  const rawCurrent = db
    .prepare(`SELECT ${PUBLIC_USER_COLUMNS}, password_hash, token_version FROM users WHERE id = ?`)
    .get(id) as (RawUserRow & { password_hash: string; token_version: number }) | undefined;

  if (!rawCurrent) {
    throw new NotFoundError("Usuário não encontrado.");
  }

  const current = toPublicUser(rawCurrent);
  const isPrimaryAdmin = isPrimaryAdminUser(current.username);

  if (input.active === false && id === actor.id) {
    throw new BadRequestError("Não é possível desativar o próprio usuário da sessão atual.");
  }

  if (isPrimaryAdmin) {
    if (input.active === false) {
      throw new BadRequestError("A conta principal @admin não pode ser desativada.");
    }
    if (input.username !== undefined && input.username.trim().toLowerCase() !== "admin") {
      throw new BadRequestError("O login da conta principal @admin não pode ser alterado.");
    }
    if (input.role === "tecnico") {
      throw new BadRequestError("A conta principal @admin mantém acesso total permanente.");
    }
    if (input.permissions && PERMISSION_KEYS.some((key) => input.permissions?.[key] === false)) {
      throw new BadRequestError("A conta principal @admin mantém acesso total permanente.");
    }
  }

  const nextActive = input.active !== undefined ? (input.active ? 1 : 0) : current.active;
  if (current.active === 1 && nextActive === 0) {
    const activeCount = db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE active = 1")
      .get() as { count: number };
    if (activeCount.count <= 1) {
      throw new BadRequestError("Deve permanecer ao menos um usuário ativo no sistema.");
    }
  }

  const nextUsername = input.username !== undefined ? input.username.trim().toLowerCase() : current.username;
  const dup = db
    .prepare("SELECT id FROM users WHERE LOWER(username) = ? AND id != ?")
    .get(nextUsername, id);
  if (dup) {
    throw new ConflictError("Este login já está sendo utilizado por outro usuário.");
  }

  const nextPermissions = isPrimaryAdmin
    ? clonePermissions(FULL_PERMISSIONS)
    : input.permissions
      ? mergePermissions(current.permissions, input.permissions)
      : input.role !== undefined && input.role !== current.role
        ? clonePermissions(input.role === "admin" ? FULL_PERMISSIONS : DEFAULT_TECNICO_PERMISSIONS)
        : clonePermissions(current.permissions);

  const nextRole: UserRole = isPrimaryAdmin
    ? "admin"
    : input.role ?? (input.permissions ? deriveRoleFromPermissions(nextPermissions) : current.role);

  const passwordChanged = Boolean(input.password);
  const roleChanged = nextRole !== current.role;
  const permissionsChanged = !hasSamePermissions(nextPermissions, current.permissions);
  const nextPasswordHash = input.password ? hashPassword(input.password) : rawCurrent.password_hash;
  const nextMustChange =
    input.must_change_password !== undefined
      ? input.must_change_password
        ? 1
        : 0
      : current.must_change_password;

  const shouldBumpTokens =
    passwordChanged || roleChanged || permissionsChanged || input.active === false || nextMustChange === 1;
  const nextTokenVersion = shouldBumpTokens ? rawCurrent.token_version + 1 : rawCurrent.token_version;
  const now = new Date().toISOString();
  const nextPasswordChangedAt = passwordChanged ? now : current.password_changed_at;

  return withTransaction(db, () => {
    db.prepare(`
      UPDATE users SET
        full_name = ?,
        username = ?,
        password_hash = ?,
        active = ?,
        role = ?,
        permissions_json = ?,
        must_change_password = ?,
        token_version = ?,
        password_changed_at = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      input.full_name !== undefined ? input.full_name.trim() : current.full_name,
      nextUsername,
      nextPasswordHash,
      nextActive,
      nextRole,
      serializeUserPermissions(nextPermissions),
      nextMustChange,
      nextTokenVersion,
      nextPasswordChangedAt,
      now,
      id
    );

    const rawUpdated = db
      .prepare(`SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE id = ?`)
      .get(id) as unknown as RawUserRow;
    const updated = toPublicUser(rawUpdated);

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "UPDATE",
      entity: "user",
      entityId: updated.id,
      summary: `Usuário atualizado: ${updated.full_name}${
        passwordChanged ? " (senha redefinida)" : permissionsChanged ? " (acessos atualizados)" : ""
      }`,
      before: current,
      after: updated,
      ipAddress
    });

    return updated;
  });
}

export function revokeUserSessions(
  db: DatabaseSync,
  id: number,
  actor: AuthUser,
  ipAddress: string
): PublicUserRow {
  const rawCurrent = db
    .prepare(`SELECT ${PUBLIC_USER_COLUMNS}, token_version FROM users WHERE id = ?`)
    .get(id) as (RawUserRow & { token_version: number }) | undefined;

  if (!rawCurrent) {
    throw new NotFoundError("Usuário não encontrado.");
  }

  const now = new Date().toISOString();
  return withTransaction(db, () => {
    db.prepare("UPDATE users SET token_version = token_version + 1, updated_at = ? WHERE id = ?").run(now, id);
    const rawUpdated = db
      .prepare(`SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE id = ?`)
      .get(id) as unknown as RawUserRow;
    const updated = toPublicUser(rawUpdated);

    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "SESSION_REVOKED",
      entity: "user",
      entityId: updated.id,
      summary: `Sessões encerradas para ${updated.full_name} por ${actor.full_name}`,
      ipAddress
    });

    return updated;
  });
}

export function deleteUser(
  db: DatabaseSync,
  id: number,
  actor: AuthUser,
  ipAddress: string
): void {
  const rawCurrent = db
    .prepare(`SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE id = ?`)
    .get(id) as RawUserRow | undefined;

  if (!rawCurrent) {
    throw new NotFoundError("Usuário não encontrado.");
  }

  const current = toPublicUser(rawCurrent);
  if (isPrimaryAdminUser(current.username)) {
    throw new BadRequestError("A conta principal @admin não pode ser excluída.");
  }
  if (current.id === actor.id) {
    throw new BadRequestError("Não é possível excluir o próprio usuário da sessão atual.");
  }
  if (current.active === 1) {
    const activeCount = db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE active = 1")
      .get() as { count: number };
    if (activeCount.count <= 1) {
      throw new BadRequestError("Deve permanecer ao menos um usuário ativo no sistema.");
    }
  }

  withTransaction(db, () => {
    db.prepare("DELETE FROM users WHERE id = ?").run(current.id);
    writeAuditLog(db, {
      userId: actor.id,
      userName: actor.full_name,
      action: "DELETE",
      entity: "user",
      entityId: current.id,
      summary: `Usuário removido: ${current.full_name} (@${current.username})`,
      before: current,
      ipAddress
    });
  });
}
