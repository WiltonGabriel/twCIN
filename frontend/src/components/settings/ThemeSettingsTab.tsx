import { Monitor, Moon, PanelLeftClose, Sun } from "lucide-react";
import { ACCENT_PRESETS, type AccentPreset, type TableDensity } from "../../hooks/useAppearancePrefs";
import type { ThemePreference } from "../../types";

interface ThemeSettingsTabProps {
  preference: ThemePreference;
  systemTheme: "light" | "dark";
  onChangeTheme: (pref: ThemePreference) => void;
  accentPreset: AccentPreset;
  onChangeAccent: (preset: AccentPreset) => void;
  density: TableDensity;
  onChangeDensity: (density: TableDensity) => void;
  sidebarCollapsed: boolean;
  onChangeSidebarCollapsed: (collapsed: boolean) => void;
}

export function ThemeSettingsTab({
  preference,
  systemTheme,
  onChangeTheme,
  accentPreset,
  onChangeAccent,
  density,
  onChangeDensity,
  sidebarCollapsed,
  onChangeSidebarCollapsed
}: ThemeSettingsTabProps) {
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
    <div className="space-y-6">
      <section className="space-y-2.5" aria-labelledby="apr-tema">
        <h3 id="apr-tema" className="text-sm font-semibold">Tema de cores</h3>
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
      </section>

      <section className="pt-4 border-t space-y-2.5" style={{ borderColor: "var(--border)" }} aria-labelledby="apr-cor">
        <h3 id="apr-cor" className="text-sm font-semibold">Cor de destaque</h3>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Paletas selecionadas com contraste garantido nos modos claro e escuro.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {ACCENT_PRESETS.map((preset) => {
            const active = accentPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeAccent(preset.id)}
                className="p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold cursor-pointer text-left"
                style={{
                  backgroundColor: active ? "var(--brand-soft)" : "var(--bg)",
                  borderColor: active ? "var(--brand)" : "var(--border)",
                  color: active ? "var(--brand)" : "var(--text)"
                }}
              >
                <span
                  className="w-4 h-4 rounded-full shrink-0 border border-black/15"
                  style={{ backgroundColor: preset.swatch }}
                  aria-hidden="true"
                />
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="pt-4 border-t grid grid-cols-1 sm:grid-cols-2 gap-4" style={{ borderColor: "var(--border)" }}>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Densidade das tabelas</h3>
          <div className="flex gap-2" role="group" aria-label="Densidade das tabelas">
            {(
              [
                ["default", "Padrão"],
                ["compact", "Compacta"]
              ] as const
            ).map(([value, label]) => {
              const active = density === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeDensity(value)}
                  className="tw-btn flex-1"
                  style={
                    active
                      ? { backgroundColor: "var(--brand-soft)", borderColor: "var(--brand)", color: "var(--brand)" }
                      : undefined
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Barra lateral</h3>
          <label
            className="flex items-center gap-2.5 p-2.5 rounded-lg border text-xs font-medium cursor-pointer"
            style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
          >
            <input
              type="checkbox"
              checked={sidebarCollapsed}
              onChange={(e) => onChangeSidebarCollapsed(e.target.checked)}
            />
            <PanelLeftClose className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Recolher barra lateral no computador (somente ícones)</span>
          </label>
        </div>
      </section>
    </div>
  );
}
