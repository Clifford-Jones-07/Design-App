"use client";

import { RotateCw, Sliders } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { BACKDROP_PRESETS, FIDELITY_PROMPTS, resolveViewAngles } from "@/lib/composer";
import { cn } from "@/lib/utils/cn";
import {
  CREATIVE_FREEDOM_LEVELS,
  RENDER_MODES,
  VIEW_ANGLE_MODES,
  type CreativeFreedom,
  type ProductBlueprint,
  type RenderMode,
  type StylePreset,
  type ViewAngleMode,
} from "@/types";

const RENDER_LABELS: Record<RenderMode, string> = {
  photoreal: "Photoreal",
  sketch: "Sketch",
  "technical-spec": "Tech spec",
};

const ANGLE_MODE_LABELS: Record<ViewAngleMode, string> = {
  "single-hero": "Single hero",
  "front-side": "Front & side",
  turnaround: "Turnaround",
};

export interface DraftSettingsPanelProps {
  blueprint: ProductBlueprint;
  stylePreset: StylePreset;
  makerNotes: string;
  onStylePresetChange: (next: StylePreset) => void;
  onMakerNotesChange: (notes: string) => void;
}

/**
 * Draft Settings card: Output Style preset, View Angle mode (backed by blueprint
 * angles), Backdrop & Lighting preset, Material Fidelity slider, and Maker Notes.
 */
export function DraftSettingsPanel({
  blueprint,
  stylePreset,
  makerNotes,
  onStylePresetChange,
  onMakerNotesChange,
}: DraftSettingsPanelProps) {
  const resolvedAngles = resolveViewAngles(blueprint, stylePreset.viewAngleMode);
  const fidelityIndex = Math.max(0, CREATIVE_FREEDOM_LEVELS.indexOf(stylePreset.creativeFreedom));
  const fidelityInfo = FIDELITY_PROMPTS[stylePreset.creativeFreedom];

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Sliders className="size-4 text-accent" />
          <CardTitle className="text-base">Draft Settings</CardTitle>
        </div>
        <p className="text-xs text-ink-muted">
          Output style, camera angles, backdrop lighting, fidelity, and construction notes.
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {/* Output Style + View Angle */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Output Style
            </span>
            <div
              role="group"
              aria-label="Output style preset"
              className="grid grid-cols-3 rounded-[var(--radius-control)] border border-line bg-surface-sunken p-1"
            >
              {RENDER_MODES.map((mode) => {
                const active = stylePreset.renderMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onStylePresetChange({ ...stylePreset, renderMode: mode })}
                    className={cn(
                      "rounded-md px-2.5 py-2 text-xs font-medium transition-colors",
                      active
                        ? "bg-surface-raised text-ink shadow-soft"
                        : "text-ink-muted hover:text-ink",
                    )}
                  >
                    {RENDER_LABELS[mode]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              View Angle
            </span>
            <div
              role="group"
              aria-label="View angle mode"
              className="grid grid-cols-3 rounded-[var(--radius-control)] border border-line bg-surface-sunken p-1"
            >
              {VIEW_ANGLE_MODES.map((mode) => {
                const active = stylePreset.viewAngleMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onStylePresetChange({ ...stylePreset, viewAngleMode: mode })}
                    className={cn(
                      "rounded-md px-2 py-2 text-xs font-medium transition-colors",
                      active
                        ? "bg-surface-raised text-ink shadow-soft"
                        : "text-ink-muted hover:text-ink",
                    )}
                  >
                    {ANGLE_MODE_LABELS[mode]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Active blueprint angle chips */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-surface-sunken/45 px-3 py-2">
          <RotateCw className="size-3.5 shrink-0 text-ink-subtle" />
          <span className="font-mono text-[11px] text-ink-subtle">
            {resolvedAngles.length} frame{resolvedAngles.length === 1 ? "" : "s"}:
          </span>
          {resolvedAngles.map((angle) => (
            <Badge key={angle.id} variant="outline" mono className="bg-surface text-[10px]">
              {angle.label} ({angle.azimuthDeg}°)
            </Badge>
          ))}
        </div>

        {/* Backdrop & Lighting */}
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
            Backdrop & Lighting
          </span>
          <div role="group" aria-label="Backdrop and lighting preset" className="flex flex-wrap gap-1.5">
            {BACKDROP_PRESETS.map((preset) => {
              const active = (stylePreset.backdrop ?? "warm-linen") === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onStylePresetChange({
                      ...stylePreset,
                      backdrop: preset.id,
                      viewContext: preset.context,
                    })
                  }
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line-strong bg-surface-raised text-ink-muted hover:text-ink",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Material Fidelity slider & stops (spec 2.3) */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="material-fidelity-slider"
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted"
            >
              Material Fidelity
            </label>
            <Badge variant="accent" mono>
              {fidelityInfo.label}
            </Badge>
          </div>
          <input
            id="material-fidelity-slider"
            type="range"
            min={0}
            max={CREATIVE_FREEDOM_LEVELS.length - 1}
            step={1}
            value={fidelityIndex}
            onChange={(e) => {
              const nextLevel = CREATIVE_FREEDOM_LEVELS[Number(e.target.value)] as CreativeFreedom;
              if (nextLevel) {
                onStylePresetChange({ ...stylePreset, creativeFreedom: nextLevel });
              }
            }}
            className="w-full accent-[var(--accent)]"
          />
          <div className="grid grid-cols-4 gap-1">
            {CREATIVE_FREEDOM_LEVELS.map((level) => {
              const active = stylePreset.creativeFreedom === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => onStylePresetChange({ ...stylePreset, creativeFreedom: level })}
                  className={cn(
                    "rounded px-1 py-1 text-center font-mono text-[11px] transition-colors",
                    active ? "bg-accent-soft font-semibold text-accent" : "text-ink-subtle hover:text-ink",
                  )}
                >
                  {FIDELITY_PROMPTS[level].label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-ink-muted">{fidelityInfo.summary}</p>
        </div>

        {/* Maker Notes */}
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
            Maker Notes
          </span>
          <textarea
            rows={3}
            value={makerNotes}
            onChange={(e) => onMakerNotesChange(e.target.value)}
            placeholder='e.g. "contrast topstitching around brim edge, relaxed unstructured crown"'
            maxLength={2000}
            className="rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
        </label>
      </CardContent>
    </Card>
  );
}
