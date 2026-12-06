import { z } from "zod";

// Mesma política de senha em todo o sistema.
export const passwordSchema = z.string().min(8, "A senha deve ter no mínimo 8 caracteres.").max(128);

export const imageDataUrl = (maxLength: number, sizeMessage: string) =>
  z
    .string()
    .max(maxLength, sizeMessage)
    .refine(
      (val) => val === "" || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(val),
      "Formato de imagem inválido. Use PNG, JPEG ou WebP."
    );

export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida. Use o formato #RRGGBB.");

// Data/hora ISO 8601 completa (ex.: 2026-11-10T20:46:07.590Z).
export const isoDateTime = (message: string) => z.string().datetime({ offset: true, message });
