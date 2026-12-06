import type { FastifyReply, FastifyRequest } from "fastify";
import type { AuthUser, UserRole } from "./auth.js";

export const PERMISSION_KEYS = [
  "painel",
  "movimentacoes",
  "calendario",
  "inventario",
  "cadastros",
  "equipe",
  "auditoria",
  "instituicao",
  "backup"
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export type UserPermissions = Record<PermissionKey, boolean>;

export const FULL_PERMISSIONS: UserPermissions = {
  painel: true,
  movimentacoes: true,
  calendario: true,
  inventario: true,
  cadastros: true,
  equipe: true,
  auditoria: true,
  instituicao: true,
  backup: true
};

export const DEFAULT_TECNICO_PERMISSIONS: UserPermissions = {
  painel: true,
  movimentacoes: true,
  calendario: true,
  inventario: true,
  cadastros: true,
  equipe: false,
  auditoria: false,
  instituicao: false,
  backup: false
};

export function isPrimaryAdminUser(username: string | null | undefined): boolean {
  return (username ?? "").trim().toLowerCase() === "admin";
}

export function clonePermissions(source: UserPermissions): UserPermissions {
  return { ...source };
}

export function mergePermissions(
  base: UserPermissions,
  patch: Partial<UserPermissions> | null | undefined
): UserPermissions {
  const next: UserPermissions = { ...base };
  if (!patch) return next;
  for (const key of PERMISSION_KEYS) {
    if (typeof patch[key] === "boolean") {
      next[key] = patch[key];
    }
  }
  return next;
}

export function parseUserPermissions(
  rawJson: string | null | undefined,
  role: UserRole,
  username?: string
): UserPermissions {
  if (isPrimaryAdminUser(username)) {
    return clonePermissions(FULL_PERMISSIONS);
  }
  const fallback = role === "admin" ? FULL_PERMISSIONS : DEFAULT_TECNICO_PERMISSIONS;
  if (!rawJson || !rawJson.trim()) {
    return clonePermissions(fallback);
  }
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return clonePermissions(fallback);
    }
    const next: UserPermissions = { ...fallback };
    for (const key of PERMISSION_KEYS) {
      if (typeof parsed[key] === "boolean") {
        next[key] = parsed[key];
      }
    }
    return next;
  } catch {
    return clonePermissions(fallback);
  }
}

export function serializeUserPermissions(perms: UserPermissions): string {
  const normalized: UserPermissions = { ...DEFAULT_TECNICO_PERMISSIONS };
  for (const key of PERMISSION_KEYS) {
    normalized[key] = Boolean(perms[key]);
  }
  return JSON.stringify(normalized);
}

export function hasAnyUserPermission(user: AuthUser | undefined, anyOf: PermissionKey[]): boolean {
  if (!user) return false;
  if (isPrimaryAdminUser(user.username)) return true;
  if (anyOf.length === 0) return true;
  return anyOf.some((key) => Boolean(user.permissions?.[key]));
}

export function requirePermission(...anyOf: PermissionKey[]) {
  return async function checkPermission(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (!hasAnyUserPermission(request.currentUser, anyOf)) {
      reply.code(403).send({
        error: "Você não tem permissão para acessar esta área."
      });
    }
  };
}
