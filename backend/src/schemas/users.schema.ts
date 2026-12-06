import { z } from "zod";
import { passwordSchema } from "./common.js";

export const userRoleEnum = z.enum(["admin", "tecnico"]);

export const userPermissionsPatchSchema = z.object({
  painel: z.boolean().optional(),
  movimentacoes: z.boolean().optional(),
  calendario: z.boolean().optional(),
  inventario: z.boolean().optional(),
  cadastros: z.boolean().optional(),
  equipe: z.boolean().optional(),
  auditoria: z.boolean().optional(),
  instituicao: z.boolean().optional(),
  backup: z.boolean().optional()
});

export const createUserSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  username: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, "Usuário deve conter apenas letras, números, ponto, hífen ou sublinhado."),
  password: passwordSchema,
  role: userRoleEnum.optional(),
  permissions: userPermissionsPatchSchema.optional(),
  must_change_password: z.boolean().optional().default(true)
});

export const updateUserSchema = z.object({
  full_name: z.string().trim().min(2).max(100).optional(),
  username: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, "Usuário deve conter apenas letras, números, ponto, hífen ou sublinhado.")
    .optional(),
  password: passwordSchema.optional(),
  role: userRoleEnum.optional(),
  permissions: userPermissionsPatchSchema.optional(),
  active: z.boolean().optional(),
  must_change_password: z.boolean().optional()
});
