import type { PageKey } from "./index";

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

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  painel: "Painel",
  movimentacoes: "Movimentações",
  calendario: "Calendário",
  inventario: "Inventário",
  cadastros: "Cadastros",
  equipe: "Equipe",
  auditoria: "Auditoria",
  instituicao: "Instituição",
  backup: "Backup"
};

export const PERMISSION_HINTS: Record<PermissionKey, string> = {
  painel: "Visão geral, alertas e busca rápida",
  movimentacoes: "Registrar e acompanhar entradas, saídas e transferências",
  calendario: "Agenda operacional, agendamentos e agenda em PDF",
  inventario: "Catálogo de equipamentos e dossiê por setor",
  cadastros: "Gerenciar setores, locais e categorias",
  equipe: "Criar usuários e definir os acessos da equipe",
  auditoria: "Consultar trilha de auditoria e gerar relatório PDF",
  instituicao: "Alterar dados da instituição, logotipo e textos de PDF",
  backup: "Baixar, exportar e restaurar cópias do banco"
};

export const PERMISSION_GROUPS: Array<{ title: string; keys: PermissionKey[] }> = [
  {
    title: "Áreas do sistema",
    keys: ["painel", "movimentacoes", "calendario", "inventario", "cadastros", "equipe", "auditoria"]
  },
  {
    title: "Configurações avançadas",
    keys: ["instituicao", "backup"]
  }
];

export function isPrimaryAdminUser(username: string | null | undefined): boolean {
  return (username ?? "").trim().toLowerCase() === "admin";
}

export function resolveUserPermissions(user: {
  username?: string;
  role?: "admin" | "tecnico";
  permissions?: Partial<UserPermissions>;
}): UserPermissions {
  if (isPrimaryAdminUser(user.username)) {
    return { ...FULL_PERMISSIONS };
  }
  const fallback = user.role === "admin" ? FULL_PERMISSIONS : DEFAULT_TECNICO_PERMISSIONS;
  if (!user.permissions) {
    return { ...fallback };
  }
  const resolved: UserPermissions = { ...fallback };
  for (const key of PERMISSION_KEYS) {
    if (typeof user.permissions[key] === "boolean") {
      resolved[key] = user.permissions[key];
    }
  }
  return resolved;
}

export function hasPermission(
  user: { username?: string; role?: "admin" | "tecnico"; permissions?: Partial<UserPermissions> } | null | undefined,
  key: PermissionKey
): boolean {
  if (!user) return false;
  if (isPrimaryAdminUser(user.username)) return true;
  if (user.permissions && typeof user.permissions[key] === "boolean") {
    return Boolean(user.permissions[key]);
  }
  const fallback = user.role === "admin" ? FULL_PERMISSIONS : DEFAULT_TECNICO_PERMISSIONS;
  return fallback[key];
}

export function hasAnyPermission(
  user: { username?: string; role?: "admin" | "tecnico"; permissions?: Partial<UserPermissions> } | null | undefined,
  keys: PermissionKey[]
): boolean {
  if (!user) return false;
  return keys.some((key) => hasPermission(user, key));
}

export const MODULE_PAGE_ORDER: Array<{ page: Exclude<PageKey, "configuracoes">; permission: PermissionKey }> = [
  { page: "painel", permission: "painel" },
  { page: "movimentacoes", permission: "movimentacoes" },
  { page: "calendario", permission: "calendario" },
  { page: "inventario", permission: "inventario" },
  { page: "cadastros", permission: "cadastros" },
  { page: "equipe", permission: "equipe" },
  { page: "auditoria", permission: "auditoria" }
];

export function canAccessPage(
  user: { username?: string; role?: "admin" | "tecnico"; permissions?: Partial<UserPermissions> } | null | undefined,
  page: PageKey
): boolean {
  if (!user) return false;
  if (page === "configuracoes") return true;
  const entry = MODULE_PAGE_ORDER.find((m) => m.page === page);
  return entry ? hasPermission(user, entry.permission) : false;
}

export function firstAllowedPage(
  user: { username?: string; role?: "admin" | "tecnico"; permissions?: Partial<UserPermissions> } | null | undefined,
  preferred?: PageKey
): PageKey {
  if (preferred && canAccessPage(user, preferred)) {
    return preferred;
  }
  const found = MODULE_PAGE_ORDER.find((m) => hasPermission(user, m.permission));
  return found ? found.page : "configuracoes";
}
