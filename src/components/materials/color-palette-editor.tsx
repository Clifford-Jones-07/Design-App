"use client";

import { Plus, RefreshCw, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";
import { nameFromHex } from "@/lib/utils/image-color";
import { MAX_PALETTE_COLORS } from "@/lib/validators/material";
import { cn } from "@/lib/utils/cn";
import type { PaletteColor } from "@/types";

export interface ColorPaletteEditorProps {
  colors: PaletteColor[];
  onChange: (next: PaletteColor[]) => void;
  onReextract?: () => void;
  reextracting?: boolean;
  className?: string;
}

/**
 * Visual proportional dominant-color strip + editable hex swatch chips.
 * Makers can tweak any auto-extracted swatch via native color picker, add a
 * missing accent color, or remove background spillover.
 */
export function ColorPaletteEditor({
  colors,
  onChange,
  onReextract,
  reextracting,
  className,
}: ColorPaletteEditorProps) {
  const [newHex, setNewHex] = useState("#A8552F");

  const updateColor = (index: number, hex: string) => {
    const normalized = hex.toUpperCase();
    onChange(
      colors.map((c, i) => (i === index ? { ...c, hex: normalized, name: nameFromHex(normalized) } : c)),
    );
  };

  const removeColor = (index: number) => {
    onChange(colors.filter((_, i) => i !== index));
  };

  const addColor = () => {
    if (colors.length >= MAX_PALETTE_COLORS) return;
    const normalized = newHex.toUpperCase();
    if (colors.some((c) => c.hex.toUpperCase() === normalized)) return;
    onChange([...colors, { hex: normalized, name: nameFromHex(normalized), weight: 0.15 }]);
  };

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      {/* Dominant color strip on neutral surround */}
      <div className="flex h-6 w-full overflow-hidden rounded-[var(--radius-control)] border border-line bg-swatch-surround/35">
        {colors.length > 0 ? (
          colors.map((swatch, idx) => (
            <div
              key={`${swatch.hex}-${idx}`}
              style={{
                backgroundColor: swatch.hex,
                flexGrow: Math.max(swatch.weight ?? 0.2, 0.08),
              }}
              title={`${swatch.name ? `${swatch.name} · ` : ""}${swatch.hex}`}
              className="h-full transition-all"
            />
          ))
        ) : (
          <div className="flex w-full items-center justify-center font-mono text-[11px] text-ink-subtle">
            No swatches yet
          </div>
        )}
      </div>

      {/* Editable swatch chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {colors.map((swatch, idx) => (
          <div
            key={`${swatch.hex}-${idx}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface-raised py-1 pl-1.5 pr-1.5 text-xs"
          >
            <label
              className="relative flex size-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-ink/20"
              style={{ backgroundColor: swatch.hex }}
              title={`Edit ${swatch.hex}`}
            >
              <input
                type="color"
                value={swatch.hex}
                aria-label={`Change color swatch ${idx + 1} (${swatch.hex})`}
                onChange={(e) => updateColor(idx, e.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
            <span className="font-mono text-[11px] text-ink">{swatch.hex}</span>
            {swatch.name && <span className="hidden text-[11px] text-ink-muted sm:inline">{swatch.name}</span>}
            <button
              type="button"
              onClick={() => removeColor(idx)}
              aria-label={`Remove color ${swatch.hex}`}
              className="rounded-full p-0.5 text-ink-subtle hover:bg-surface-sunken hover:text-ink"
            >
              <X className="size-3" />
            </button>
          </div>
        ))}

        {colors.length < MAX_PALETTE_COLORS && (
          <div className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong bg-surface-sunken/60 py-0.5 pl-1.5 pr-1">
            <label
              className="relative flex size-5 cursor-pointer overflow-hidden rounded-full border border-ink/20"
              style={{ backgroundColor: newHex }}
              title="Pick color to add"
            >
              <input
                type="color"
                value={newHex}
                aria-label="Pick new swatch color"
                onChange={(e) => setNewHex(e.target.value.toUpperCase())}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
            <button
              type="button"
              onClick={addColor}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <Plus className="size-3" />
              Add
            </button>
          </div>
        )}

        {onReextract && (
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={<RefreshCw className={cn(reextracting && "animate-spin")} />}
            onClick={onReextract}
            disabled={reextracting}
            className="h-7 px-2 text-xs"
          >
            Re-extract
          </Button>
        )}
      </div>
    </div>
  );
}
