import { useEffect, useState } from "react";
import type { PageKey } from "../types";

export type AccentPreset = "blue" | "slate" | "green" | "red";
export type TableDensity = "default" | "compact";

export const ACCENT_PRESETS: Array<{ id: AccentPreset; label: string; swatch: string }> = [
  { id: "blue", label: "Azul padrão", swatch: "#0f3b7a" },
  { id: "slate", label: "Grafite", swatch: "#334155" },
  { id: "green", label: "Verde", swatch: "#166534" },
  { id: "red", label: "Vermelho", swatch: "#b91c1c" }
];

const ACCENT_KEY = "twcin:accent";
const DENSITY_KEY = "twcin:density";
const SIDEBAR_KEY = "twcin:sidebar-collapsed";
const DEFAULT_PAGE_KEY = "twcin:default-page";

function readStorage<T extends string>(key: string, valid: readonly T[], fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key) as T | null;
    if (raw && valid.includes(raw)) return raw;
  } catch {
    // ignore storage restriction
  }
  return fallback;
}

function readBoolStorage(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch {
    // ignore
  }
  return fallback;
}

const VALID_PAGES: readonly PageKey[] = [
  "painel",
  "movimentacoes",
  "calendario",
  "inventario",
  "cadastros",
  "equipe",
  "auditoria",
  "configuracoes"
];

export interface AppearancePrefsState {
  accentPreset: AccentPreset;
  setAccentPreset: (next: AccentPreset) => void;
  density: TableDensity;
  setDensity: (next: TableDensity) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (next: boolean) => void;
  defaultPage: PageKey;
  setDefaultPage: (next: PageKey) => void;
}

export function useAppearancePrefs(): AppearancePrefsState {
  const [accentPreset, setAccentState] = useState<AccentPreset>(() =>
    readStorage(ACCENT_KEY, ["blue", "slate", "green", "red"] as const, "blue")
  );
  const [density, setDensityState] = useState<TableDensity>(() =>
    readStorage(DENSITY_KEY, ["default", "compact"] as const, "default")
  );
  const [sidebarCollapsed, setSidebarState] = useState<boolean>(() => readBoolStorage(SIDEBAR_KEY, false));
  const [defaultPage, setDefaultPageState] = useState<PageKey>(() =>
    readStorage(DEFAULT_PAGE_KEY, VALID_PAGES, "painel")
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-accent", accentPreset);
  }, [accentPreset]);

  useEffect(() => {
    document.documentElement.setAttribute("data-density", density);
  }, [density]);

  const setAccentPreset = (next: AccentPreset) => {
    setAccentState(next);
    try {
      window.localStorage.setItem(ACCENT_KEY, next);
    } catch {
      // ignore
    }
  };

  const setDensity = (next: TableDensity) => {
    setDensityState(next);
    try {
      window.localStorage.setItem(DENSITY_KEY, next);
    } catch {
      // ignore
    }
  };

  const setSidebarCollapsed = (next: boolean) => {
    setSidebarState(next);
    try {
      window.localStorage.setItem(SIDEBAR_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const setDefaultPage = (next: PageKey) => {
    setDefaultPageState(next);
    try {
      window.localStorage.setItem(DEFAULT_PAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  return {
    accentPreset,
    setAccentPreset,
    density,
    setDensity,
    sidebarCollapsed,
    setSidebarCollapsed,
    defaultPage,
    setDefaultPage
  };
}
