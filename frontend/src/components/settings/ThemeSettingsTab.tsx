import { Monitor, Moon, Sun } from "lucide-react";
import type { ThemePreference } from "../../types";

interface ThemeSettingsTabProps {
  preference: ThemePreference;
  systemTheme: "light" | "dark";
  onChangeTheme: (pref: ThemePreference) => void;
}

export function ThemeSettingsTab({ preference, systemTheme, onChangeTheme }: ThemeSettingsTabProps) {
  const themeOptions: Array<{ value: ThemePreference; label: string; detail: string; icon: typeof Monitor }> = [
    {
      value: "system",
      label: "Padrão do sistema",
      detail: `Segue o dispositivo (${systemTheme === "dark" ? "Escuro" : "Claro"})`,
      icon: Monitor
    },
    { value: "light", label: "Claro", detail: "Fundo claro e nítido", icon: Sun },
    { value: "dark", label: "Escuro", detail: "Superfícies escuras para menor fadiga visual", icon: Moon }
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {themeOptions.map((opt) => {
        const Icon = opt.icon;
        const checked = preference === opt.value;
        return (
          <label
            key={opt.value}
            className="p-4 rounded-xl border flex items-start gap-2.5 cursor-pointer"
            style={{
              backgroundColor: checked ? "var(--brand-soft)" : "var(--bg)",
              borderColor: checked ? "var(--brand)" : "var(--border)"
            }}
          >
            <input
              type="radio"
              name="theme-preference"
              value={opt.value}
              checked={checked}
              onChange={() => onChangeTheme(opt.value)}
              className="mt-1"
            />
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{opt.label}</span>
              </div>
              <span className="block text-xs" style={{ color: "var(--text-muted)" }}>{opt.detail}</span>
            </div>
          </label>
        );
      })}
    </div>
  );
}
