import { CAT_NAME } from "../lib/brand";
import { useState } from "react";
import { Check, Palette, Plus, RotateCcw, SlidersHorizontal, Trash2, Type, X } from "lucide-react";
import { useStore } from "../lib/store";
import {
  ACCENT_SWATCHES,
  BUILTIN_THEMES,
  CONTENT_WIDTHS,
  FONT_PRESETS,
  isDarkHex,
  RADIUS_STYLES,
  resolveThemeDef,
  SURFACE_STYLES,
  type ThemeDef,
} from "../lib/themes";
import type { ContentWidth, CustomThemePreset, FontPreset, RadiusStyle, SurfaceStyle } from "../lib/types";
import { uid } from "../lib/types";
import { useDialog } from "../lib/useDialog";
import { cn } from "../utils/cn";

type StudioTab = "themes" | "colors" | "layout";

export default function AppearanceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore();
  const [tab, setTab] = useState<StudioTab>("themes");
  const [presetName, setPresetName] = useState("");
  const panelRef = useDialog(open, onClose);

  if (!open) return null;

  const ap = s.settings.appearance;
  const currentId =
    s.settings.theme === "night" ? "midnight" : s.settings.theme === "paper" ? "atelier" : s.settings.theme;
  const activeBase = resolveThemeDef(currentId, ap.savedThemes);

  const effectivePaper = ap.paperOverride || activeBase.paper;
  const effectiveDark = ap.paperOverride ? isDarkHex(effectivePaper) : activeBase.dark;
  const effectiveRail = ap.railOverride || activeBase.rail;
  const effectiveInk =
    ap.inkOverride ||
    (ap.paperOverride && effectiveDark !== activeBase.dark
      ? effectiveDark
        ? "#eee8dc"
        : "#1b1915"
      : activeBase.ink);
  const effectiveAccent = ap.accentOverride || activeBase.accent;
  const effectiveAccent2 = ap.accent2Override || activeBase.accent2;

  const hasColorOverrides = Boolean(
    ap.accentOverride || ap.accent2Override || ap.paperOverride || ap.railOverride || ap.inkOverride,
  );

  const selectTheme = (id: string) => {
    s.setSettings({
      theme: id,
      appearance: {
        ...ap,
        accentOverride: "",
        accent2Override: "",
        paperOverride: "",
        railOverride: "",
        inkOverride: "",
      },
    });
  };

  const saveCustomPreset = () => {
    const clean = presetName.trim() || `Custom ${(ap.savedThemes?.length ?? 0) + 1}`;
    const preset: CustomThemePreset = {
      id: `custom-${uid()}`,
      name: clean,
      dark: isDarkHex(effectivePaper),
      paper: effectivePaper,
      rail: effectiveRail,
      ink: effectiveInk,
      accent: effectiveAccent,
      accent2: effectiveAccent2,
    };
    s.setSettings({
      theme: preset.id,
      appearance: {
        ...ap,
        accentOverride: "",
        accent2Override: "",
        paperOverride: "",
        railOverride: "",
        inkOverride: "",
        savedThemes: [preset, ...(ap.savedThemes ?? [])].slice(0, 12),
      },
    });
    setPresetName("");
    s.toast("ok", `Saved theme “${clean}”`);
  };

  const deleteCustomPreset = (id: string) => {
    const nextSaved = (ap.savedThemes ?? []).filter((t) => t.id !== id);
    s.setSettings({
      theme: currentId === id ? "atelier" : s.settings.theme,
      appearance: { ...ap, savedThemes: nextSaved },
    });
  };

  const lightThemes = BUILTIN_THEMES.filter((t) => !t.dark);
  const darkThemes = BUILTIN_THEMES.filter((t) => t.dark);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="appearance-title"
    >
      <div className="absolute inset-0 bg-black/30" aria-hidden="true" onClick={onClose} />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="settle relative flex max-h-[86vh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-linehard bg-paper shadow-[var(--shadow-2)] focus:outline-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-linesoft px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Palette size={15} className="text-accent" />
            <h3 id="appearance-title" className="display text-[15px] text-ink">Appearance</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close appearance"
            className="focus-ring rounded-md p-1 text-ink3 hover:bg-raise hover:text-ink"
          >
            <X size={15} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-linesoft px-5 pt-2">
          {(
            [
              ["themes", "Themes", <Palette size={13} />],
              ["colors", "Colors", <SlidersHorizontal size={13} />],
              ["layout", "Type & Page", <Type size={13} />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "focus-ring inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 pt-1 text-[12.5px] transition-colors",
                tab === id
                  ? "border-accent font-medium text-ink"
                  : "border-transparent text-ink3 hover:text-ink2",
              )}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="thin flex-1 overflow-y-auto px-5 py-4">
          {tab === "themes" && (
            <div className="space-y-5">
              <div>
                <p className="smallcaps mb-2.5 text-ink3">Light papers</p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {lightThemes.map((t) => (
                    <ThemeCard
                      key={t.id}
                      theme={t}
                      active={currentId === t.id && !hasColorOverrides}
                      onSelect={() => selectTheme(t.id)}
                    />
                  ))}
                </div>
              </div>

              <div>
                <p className="smallcaps mb-2.5 text-ink3">Dark boards</p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {darkThemes.map((t) => (
                    <ThemeCard
                      key={t.id}
                      theme={t}
                      active={currentId === t.id && !hasColorOverrides}
                      onSelect={() => selectTheme(t.id)}
                    />
                  ))}
                </div>
              </div>

              {!!ap.savedThemes?.length && (
                <div>
                  <p className="smallcaps mb-2.5 text-ink3">Your saved themes</p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {ap.savedThemes.map((c) => (
                      <div key={c.id} className="group relative">
                        <ThemeCard
                          theme={{
                            id: "atelier",
                            name: c.name,
                            vibe: "Custom",
                            dark: c.dark,
                            desk: c.rail,
                            rail: c.rail,
                            paper: c.paper,
                            paper2: c.rail,
                            ink: c.ink,
                            ink2: c.ink,
                            ink3: c.ink,
                            accent: c.accent,
                            accent2: c.accent2,
                            accent3: c.accent,
                            mark: c.accent,
                            ok: c.accent2,
                            warn: c.accent,
                            err: c.accent,
                          }}
                          active={currentId === c.id && !hasColorOverrides}
                          onSelect={() => selectTheme(c.id)}
                        />
                        <button
                          type="button"
                          title="Delete saved theme"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteCustomPreset(c.id);
                          }}
                          className="focus-ring absolute right-1.5 top-1.5 rounded bg-paper/90 p-1 text-ink3 opacity-0 shadow-sm transition-opacity hover:text-err group-hover:opacity-100"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "colors" && (
            <div className="space-y-5">
              {/* Accent ink swatches */}
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="smallcaps text-ink3">Primary accent ink</span>
                  {ap.accentOverride && (
                    <button
                      type="button"
                      onClick={() => s.setAppearance({ accentOverride: "" })}
                      className="focus-ring text-[11px] text-ink3 hover:text-ink"
                    >
                      reset
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_SWATCHES.map((sw) => {
                    const selected = effectiveAccent.toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.name}
                        onClick={() => s.setAppearance({ accentOverride: sw.hex })}
                        className="focus-ring relative flex h-7 w-7 items-center justify-center rounded-full border transition-transform hover:scale-110"
                        style={{
                          background: sw.hex,
                          borderColor: selected ? "var(--ink)" : "transparent",
                          boxShadow: selected ? "0 0 0 2px var(--paper) inset" : undefined,
                        }}
                      >
                        {selected && <Check size={12} className="text-white" strokeWidth={2.5} />}
                      </button>
                    );
                  })}
                  <label
                    title="Pick any custom accent color"
                    className="focus-ring inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-paper2 px-2.5 text-[11px] text-ink2 hover:border-linehard"
                  >
                    <input
                      type="color"
                      value={effectiveAccent}
                      onChange={(e) => s.setAppearance({ accentOverride: e.target.value })}
                      className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <span className="font-mono">{effectiveAccent}</span>
                  </label>
                </div>
              </div>

              {/* Fine-grained custom palette */}
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="smallcaps text-ink3">Custom palette</span>
                  {hasColorOverrides && (
                    <button
                      type="button"
                      onClick={() =>
                        s.setAppearance({
                          accentOverride: "",
                          accent2Override: "",
                          paperOverride: "",
                          railOverride: "",
                          inkOverride: "",
                        })
                      }
                      className="focus-ring text-[11px] text-ink3 hover:text-ink"
                    >
                      clear all overrides
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <ColorField
                    label="Page"
                    value={effectivePaper}
                    overridden={Boolean(ap.paperOverride)}
                    onChange={(v) => s.setAppearance({ paperOverride: v })}
                    onReset={() => s.setAppearance({ paperOverride: "" })}
                  />
                  <ColorField
                    label="Sidebar"
                    value={effectiveRail}
                    overridden={Boolean(ap.railOverride)}
                    onChange={(v) => s.setAppearance({ railOverride: v })}
                    onReset={() => s.setAppearance({ railOverride: "" })}
                  />
                  <ColorField
                    label="Ink"
                    value={effectiveInk}
                    overridden={Boolean(ap.inkOverride)}
                    onChange={(v) => s.setAppearance({ inkOverride: v })}
                    onReset={() => s.setAppearance({ inkOverride: "" })}
                  />
                  <ColorField
                    label="Secondary"
                    value={effectiveAccent2}
                    overridden={Boolean(ap.accent2Override)}
                    onChange={(v) => s.setAppearance({ accent2Override: v })}
                    onReset={() => s.setAppearance({ accent2Override: "" })}
                  />
                </div>
              </div>

              {/* Save custom theme */}
              <div className="rounded-lg border border-line bg-paper2 p-3">
                <span className="smallcaps mb-2 block text-ink3">Save current colors as a theme</span>
                <div className="flex gap-2">
                  <input
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && saveCustomPreset()}
                    placeholder="Theme name (e.g. Late Night Indigo)"
                    className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2.5 py-1.5 text-[12.5px] text-ink placeholder:text-ink3 outline-none focus:border-linehard"
                  />
                  <button
                    type="button"
                    onClick={saveCustomPreset}
                    className="focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-paper hover:bg-ink2"
                  >
                    <Plus size={13} /> Save
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "layout" && (
            <div className="space-y-5">
              {/* Typography pairing */}
              <div>
                <p className="smallcaps mb-2 text-ink3">Typography</p>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(FONT_PRESETS) as FontPreset[]).map((fid) => {
                    const f = FONT_PRESETS[fid];
                    const active = ap.font === fid;
                    return (
                      <button
                        key={fid}
                        type="button"
                        onClick={() => s.setAppearance({ font: fid })}
                        className={cn(
                          "focus-ring rounded-lg border px-3 py-2.5 text-left transition-colors",
                          active ? "border-accent bg-accent/6" : "border-line bg-paper2/60 hover:border-linehard",
                        )}
                      >
                        <span className="block text-[14.5px] font-semibold text-ink" style={{ fontFamily: f.display }}>
                          {f.name}
                        </span>
                        <span className="mt-0.5 block text-[12px] text-ink3" style={{ fontFamily: f.text }}>
                          {f.sample} · Aa Bb 123
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Reading size */}
              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <span className="smallcaps text-ink3">Reading size</span>
                  <span className="font-mono text-[11.5px] text-accent">{Number(ap.fontSize).toFixed(1)}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={20}
                  step={0.5}
                  value={ap.fontSize}
                  onChange={(e) => s.setAppearance({ fontSize: parseFloat(e.target.value) })}
                  className="w-full cursor-pointer"
                />
              </div>

              {/* Paper texture */}
              <div>
                <p className="smallcaps mb-2 text-ink3">Page surface</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {SURFACE_STYLES.map((st) => {
                    const active = ap.surface === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => s.setAppearance({ surface: st.id as SurfaceStyle })}
                        className={cn(
                          "focus-ring overflow-hidden rounded-lg border text-left transition-colors",
                          active ? "border-accent" : "border-line hover:border-linehard",
                        )}
                      >
                        <SurfacePreview kind={st.id} />
                        <div className="px-2 py-1.5">
                          <span className={cn("block text-[11.5px] font-medium", active ? "text-accent" : "text-ink")}>
                            {st.name}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Reading width & corner radius */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="smallcaps mb-2 text-ink3">Reading width</p>
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-paper2 p-1">
                    {(Object.keys(CONTENT_WIDTHS) as ContentWidth[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => s.setAppearance({ width: w })}
                        className={cn(
                          "focus-ring rounded-md py-1.5 text-[11.5px] transition-colors",
                          ap.width === w ? "bg-paper font-medium text-ink shadow-[var(--shadow-1)]" : "text-ink3 hover:text-ink2",
                        )}
                      >
                        {CONTENT_WIDTHS[w].name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="smallcaps mb-2 text-ink3">Corners</p>
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-paper2 p-1">
                    {(Object.keys(RADIUS_STYLES) as RadiusStyle[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => s.setAppearance({ radius: r })}
                        className={cn(
                          "focus-ring rounded-md py-1.5 text-[11.5px] transition-colors",
                          ap.radius === r ? "bg-paper font-medium text-ink shadow-[var(--shadow-1)]" : "text-ink3 hover:text-ink2",
                        )}
                      >
                        {RADIUS_STYLES[r].name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Cat companion controls */}
              <div className="rounded-lg border border-line bg-paper2 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="smallcaps text-ink3">{CAT_NAME} companion</span>
                  <button
                    type="button"
                    onClick={() => s.setAppearance({ catEnabled: !ap.catEnabled })}
                    className="focus-ring flex items-center gap-2 text-[11.5px] text-ink2"
                  >
                    <span
                      className="flex h-[16px] w-[30px] items-center rounded-full border transition-colors"
                      style={{
                        borderColor: ap.catEnabled ? "var(--accent)" : "var(--line-hard)",
                        background: ap.catEnabled ? "var(--accent)" : "transparent",
                      }}
                    >
                      <span
                        className="h-[10px] w-[10px] rounded-full bg-paper transition-all"
                        style={{ marginLeft: ap.catEnabled ? 16 : 3 }}
                      />
                    </span>
                    {ap.catEnabled ? "On" : "Off"}
                  </button>
                </div>
                {ap.catEnabled && (
                  <div className="grid grid-cols-3 gap-1 rounded-md border border-line bg-paper p-1">
                    {(
                      [
                        ["small", "Small"],
                        ["normal", "Normal"],
                        ["large", "Large"],
                      ] as const
                    ).map(([sz, label]) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => s.setAppearance({ catSize: sz })}
                        className={cn(
                          "focus-ring rounded py-1 text-[11.5px] transition-colors",
                          (ap.catSize || "normal") === sz
                            ? "bg-raise font-medium text-ink"
                            : "text-ink3 hover:text-ink2",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[11px] leading-snug text-ink3">
                  {CAT_NAME} thinks, blinks, and keeps you company for each discovery.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-linesoft px-5 py-3">
          <button
            type="button"
            onClick={() => {
              s.resetAppearance();
              s.toast("info", "Appearance reset to Atelier");
            }}
            className="focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-ink3 hover:bg-raise hover:text-ink"
          >
            <RotateCcw size={12} /> Reset default
          </button>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring rounded-full bg-ink px-4 py-1.5 text-[12.5px] font-medium text-paper hover:bg-ink2"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function ThemeCard({ theme, active, onSelect }: { theme: ThemeDef; active: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "focus-ring group flex flex-col overflow-hidden rounded-lg border text-left transition-all",
        active ? "border-accent shadow-[var(--shadow-1)]" : "border-line hover:border-linehard",
      )}
    >
      {/* Miniature live desk preview */}
      <div className="flex h-14 w-full border-b border-black/10" style={{ background: theme.paper }}>
        <div className="w-1/4 border-r border-black/10 p-1.5" style={{ background: theme.rail }}>
          <div className="h-1.5 w-3/4 rounded-full opacity-50" style={{ background: theme.ink }} />
          <div className="mt-1.5 h-1 w-full rounded-full opacity-25" style={{ background: theme.ink }} />
          <div className="mt-1 h-1 w-2/3 rounded-full opacity-25" style={{ background: theme.ink }} />
        </div>
        <div className="flex flex-1 flex-col justify-between p-2">
          <div className="space-y-1">
            <div className="h-1.5 w-3/5 rounded-full opacity-80" style={{ background: theme.ink }} />
            <div className="h-1 w-4/5 rounded-full opacity-35" style={{ background: theme.ink }} />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: theme.accent }} />
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: theme.accent2 }} />
            <span className="ml-auto h-2 w-6 rounded-full opacity-75" style={{ background: theme.ink }} />
          </div>
        </div>
      </div>

      {/* Label */}
      <div className="flex items-center justify-between gap-1 bg-paper2/60 px-2.5 py-2">
        <div className="min-w-0">
          <span className={cn("block truncate text-[12px] font-medium", active ? "text-accent" : "text-ink")}>
            {theme.name}
          </span>
          <span className="block truncate text-[10px] text-ink3">{theme.vibe}</span>
        </div>
        {active && <Check size={13} className="shrink-0 text-accent" />}
      </div>
    </button>
  );
}

function ColorField({
  label,
  value,
  overridden,
  onChange,
  onReset,
}: {
  label: string;
  value: string;
  overridden: boolean;
  onChange: (hex: string) => void;
  onReset: () => void;
}) {
  return (
    <div className="rounded-lg border border-line bg-paper2 p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[11px] font-medium text-ink2">{label}</span>
        {overridden && (
          <button type="button" onClick={onReset} className="text-[10px] text-ink3 hover:text-ink">
            ×
          </button>
        )}
      </div>
      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-6 w-7 cursor-pointer rounded border border-line bg-transparent p-0"
        />
        <span className="truncate font-mono text-[10.5px] text-ink3">{value}</span>
      </label>
    </div>
  );
}

function SurfacePreview({ kind }: { kind: SurfaceStyle }) {
  const style: React.CSSProperties =
    kind === "dots"
      ? { backgroundColor: "var(--paper)", backgroundImage: "radial-gradient(var(--line-hard) 1px, transparent 1px)", backgroundSize: "8px 8px" }
      : kind === "grid"
        ? {
            backgroundColor: "var(--paper)",
            backgroundImage: "linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)",
            backgroundSize: "10px 10px",
          }
        : kind === "ruled"
          ? { backgroundColor: "var(--paper)", backgroundImage: "linear-gradient(transparent 9px, var(--line) 10px)", backgroundSize: "100% 10px" }
          : kind === "grain"
            ? {
                backgroundColor: "var(--paper)",
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.95' numOctaves='2'/%3E%3C/filter%3E%3Crect width='80' height='80' filter='url(%23g)' opacity='.12'/%3E%3C/svg%3E\")",
              }
            : { backgroundColor: "var(--paper)" };
  return <div className="h-9 w-full border-b border-linesoft" style={style} />;
}
