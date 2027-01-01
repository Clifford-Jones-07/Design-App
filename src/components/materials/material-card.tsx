/* eslint-disable @next/next/no-img-element */
"use client";

import { AlertTriangle, Ban, Pencil, Sparkles } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { formatQuantity, MATERIAL_FINISH_LABELS, MATERIAL_TYPE_META } from "@/data/materials";
import { cn } from "@/lib/utils/cn";
import type { MaterialStockStatus, MaterialSwatch } from "@/types";

export interface MaterialCardProps {
  material: MaterialSwatch;
  onSelect: (material: MaterialSwatch) => void;
  onToggleStock: (material: MaterialSwatch, nextStatus: MaterialStockStatus) => void;
  busy?: boolean;
}

/**
 * Tactile material swatch card showing photo on neutral surround, proportional
 * dominant color strip, finish & quantity badges, and quick Low / Out-of-Stock toggles.
 */
export function MaterialCard({ material, onSelect, onToggleStock, busy }: MaterialCardProps) {
  const typeMeta = MATERIAL_TYPE_META[material.materialType];
  const isLow = material.stockStatus === "low";
  const isOut = material.stockStatus === "out-of-stock";

  return (
    <Card
      className={cn(
        "group flex flex-col overflow-hidden transition-all hover:border-line-strong hover:shadow-lifted",
        isOut && "opacity-85",
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(material)}
        className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset"
      >
        {/* Photo on neutral surround so fabric/wood/glaze colors read true */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-swatch-surround/30">
          <img
            src={material.thumbnailUrl ?? material.photoUrl}
            alt={material.name}
            loading="lazy"
            className={cn(
              "h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]",
              isOut && "grayscale-[35%]",
            )}
          />

          <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
            {material.isSample ? (
              <Badge variant="warning" mono className="shadow-soft">
                <Sparkles />
                Sample
              </Badge>
            ) : (
              <span />
            )}

            {isOut ? (
              <Badge variant="danger" mono className="shadow-soft">
                <Ban />
                Out of stock
              </Badge>
            ) : isLow ? (
              <Badge variant="warning" mono className="shadow-soft">
                <AlertTriangle />
                Low stock
              </Badge>
            ) : null}
          </div>
        </div>

        {/* Dominant color strip directly beneath swatch photo */}
        <div
          aria-label="Dominant color palette"
          className="flex h-3 w-full border-y border-line bg-swatch-surround/30"
        >
          {material.colorPalette.length > 0 ? (
            material.colorPalette.map((color, idx) => (
              <span
                key={`${color.hex}-${idx}`}
                style={{
                  backgroundColor: color.hex,
                  flexGrow: Math.max(color.weight ?? 0.2, 0.08),
                }}
                title={`${color.name ? `${color.name} · ` : ""}${color.hex}`}
                className="h-full"
              />
            ))
          ) : (
            <span className="h-full w-full bg-surface-sunken" />
          )}
        </div>

        {/* Metadata body */}
        <div className="flex flex-1 flex-col gap-2.5 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 text-base font-semibold leading-snug text-ink group-hover:text-accent">
              {material.name}
            </h3>
            <Badge
              variant={isOut ? "danger" : isLow ? "warning" : "kraft"}
              mono
              className="shrink-0"
            >
              {formatQuantity(material.quantityOnHand, material.unit)}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{typeMeta.label}</Badge>
            <Badge variant="neutral">{MATERIAL_FINISH_LABELS[material.finish]}</Badge>
            {material.colorPalette.slice(0, 3).map((c, idx) => (
              <span
                key={`${c.hex}-${idx}`}
                title={`${c.name ? `${c.name} ` : ""}${c.hex}`}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-sunken/60 px-2 py-0.5 font-mono text-[10px] text-ink-muted"
              >
                <span
                  className="size-2.5 rounded-full border border-ink/20"
                  style={{ backgroundColor: c.hex }}
                />
                {c.hex}
              </span>
            ))}
          </div>

          {material.textureNotes ? (
            <p className="line-clamp-2 text-xs leading-relaxed text-ink-muted">
              {material.textureNotes}
            </p>
          ) : (
            <p className="text-xs italic text-ink-subtle">No texture notes yet — click to edit.</p>
          )}
        </div>
      </button>

      {/* Quick stock-status toggle + edit footer */}
      <div className="flex items-center justify-between gap-2 border-t border-line bg-surface-sunken/35 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            aria-pressed={isLow}
            onClick={() => onToggleStock(material, isLow ? "in-stock" : "low")}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors disabled:opacity-50",
              isLow
                ? "border-warning/40 bg-warning-soft text-warning"
                : "border-line bg-surface-raised text-ink-muted hover:border-line-strong hover:text-ink",
            )}
          >
            <AlertTriangle className="size-3" />
            Low
          </button>
          <button
            type="button"
            disabled={busy}
            aria-pressed={isOut}
            onClick={() => onToggleStock(material, isOut ? "in-stock" : "out-of-stock")}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors disabled:opacity-50",
              isOut
                ? "border-danger/40 bg-danger-soft text-danger"
                : "border-line bg-surface-raised text-ink-muted hover:border-line-strong hover:text-ink",
            )}
          >
            <Ban className="size-3" />
            Out of stock
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSelect(material)}
          className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink-muted hover:bg-surface-sunken hover:text-ink"
        >
          <Pencil className="size-3" />
          Edit
        </button>
      </div>
    </Card>
  );
}
