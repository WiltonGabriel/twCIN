import { z } from "zod";
import { passwordSchema } from "./common.js";

export const loginSchema = z.object({
  username: z.string().trim().min(2).max(60),
  password: z.string().min(1).max(128)
});

export const setupSchema = z.object({
  full_name: z.string().trim().min(2).max(100).optional(),
  username: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, "Usuário deve conter apenas letras, números, ponto, hífen ou sublinhado."),
  password: passwordSchema,
  app_name: z.string().trim().min(1).max(60).optional(),
  org_name: z.string().trim().min(1).max(120).optional()
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1, "Informe a senha atual.").max(128),
  new_password: passwordSchema
});
