import { z } from "zod";
import { hexColorSchema, imageDataUrl } from "./common.js";

export const updateSettingsSchema = z.object({
  app_name: z.string().trim().min(1).max(60).optional(),
  org_name: z.string().trim().min(1).max(120).optional(),
  org_subtitle: z.string().trim().max(140).optional(),
  org_document: z.string().trim().max(60).optional(),
  org_address: z.string().trim().max(200).optional(),
  org_contact: z.string().trim().max(160).optional(),
  loan_term_text: z.string().trim().max(1000).optional(),
  entry_term_text: z.string().trim().max(1000).optional(),
  loan_term_footer: z.string().trim().max(300).optional(),
  logo_data_url: imageDataUrl(750_000, "A imagem da logo excede o tamanho máximo permitido.").optional(),
  loan_default_days: z.number().int().min(0, "Prazo inválido.").max(365, "O prazo máximo é de 365 dias.").optional(),
  due_alert_days: z.number().int().min(0, "Antecedência inválida.").max(30, "O máximo é de 30 dias.").optional(),
  theme_preset: z.string().trim().min(1).max(32).optional(),
  brand_color: hexColorSchema.optional(),
  accent_color: hexColorSchema.optional(),
  bg_color: z.union([z.literal(""), hexColorSchema]).optional(),
  bg_image_data_url: imageDataUrl(2_100_000, "A imagem de fundo excede o tamanho máximo permitido (1,5 MB).").optional(),
  bg_overlay_opacity: z.number().int().min(0).max(95).optional()
});
