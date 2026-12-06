import type { PublicSettings } from "../types";

export interface ThemePalettePreset {
  id: string;
  name: string;
  brandColor: string;
  accentColor: string;
  bgColor: string;
}

export const THEME_PRESETS: ThemePalettePreset[] = [
  { id: "cin", name: "Institucional (Azul & Vermelho)", brandColor: "#002d6b", accentColor: "#c81018", bgColor: "" },
  { id: "oceano", name: "Oceano (Cobalto & Ciano)", brandColor: "#0f4c81", accentColor: "#0284c7", bgColor: "#f0f7ff" },
  { id: "esmeralda", name: "Esmeralda (Verde & Petróleo)", brandColor: "#047857", accentColor: "#0f766e", bgColor: "#f0fdf7" },
  { id: "indigo", name: "Índigo (Roxo & Magenta)", brandColor: "#4338ca", accentColor: "#db2777", bgColor: "#f5f3ff" },
  { id: "grafite", name: "Grafite (Corporativo & Âmbar)", brandColor: "#1e293b", accentColor: "#d97706", bgColor: "#f8fafc" },
  { id: "vinho", name: "Bordô (Vinho & Terracota)", brandColor: "#881337", accentColor: "#b45309", bgColor: "#fff5f7" }
];

function parseHex(hex: string | undefined, fallback: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex || "") ? (hex as string) : fallback;
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16)
  ];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

function mixRgb(a: [number, number, number], b: [number, number, number], weightB: number): [number, number, number] {
  const w = Math.max(0, Math.min(1, weightB));
  return [
    a[0] * (1 - w) + b[0] * w,
    a[1] * (1 - w) + b[1] * w,
    a[2] * (1 - w) + b[2] * w
  ];
}

/** Luminância relativa WCAG (CIE XYZ D65 Y). */
export function relativeLuminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Retorna cor de texto legível (#ffffff ou #0f172a) para um fundo sólido. */
export function readableForeground(hex: string): string {
  return relativeLuminance(parseHex(hex, "#002d6b")) > 0.17913 ? "#0f172a" : "#ffffff";
}

/** Ajusta `bg_color` para preservar legibilidade de texto tanto no tema claro quanto no escuro. */
export function resolveBgHex(bgColor: string | null | undefined, isDark: boolean): string | null {
  if (!bgColor || !/^#[0-9a-fA-F]{6}$/.test(bgColor)) {
    return null;
  }
  const chosenBg = parseHex(bgColor, "#f4f6fa");
  if (isDark) {
    return toHex(mixRgb([9, 14, 26], chosenBg, 0.16));
  }
  // Em tema claro, cores escuras são suavizadas com branco para garantir contraste do texto escuro (--text).
  const adjusted = relativeLuminance(chosenBg) < 0.55 ? mixRgb([255, 255, 255], chosenBg, 0.24) : chosenBg;
  return toHex(adjusted);
}

export function applyOrganizationAppearance(settings: PublicSettings, resolvedTheme: "light" | "dark"): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const isDark = resolvedTheme === "dark";

  root.style.removeProperty("--brand");
  root.style.removeProperty("--brand-hover");
  root.style.removeProperty("--brand-fg");
  root.style.removeProperty("--brand-soft");
  root.style.removeProperty("--cin-red");
  root.style.removeProperty("--cin-red-soft");
  root.style.removeProperty("--bg");
  root.style.removeProperty("--surface-alt");
  root.style.removeProperty("--app-bg-layer");

  if (settings.app_name || settings.org_name) {
    document.title = [settings.app_name || "twCIN", settings.org_name || "Setor de TI"].join(" — ");
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute("content", isDark ? "#0b0f17" : "#0f3b7a");
  }

  const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (iconLink) {
    if (settings.logo_data_url) {
      iconLink.type = settings.logo_data_url.match(/^data:(image\/[a-z+.-]+);/i)?.[1] ?? "image/png";
      iconLink.href = settings.logo_data_url;
    } else {
      iconLink.type = "image/png";
      iconLink.href = "/icons/icon-192.png";
    }
  }
}
