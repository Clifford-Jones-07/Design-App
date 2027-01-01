/* eslint-disable @next/next/no-img-element */
"use client";

import { Crosshair, Maximize2, Minimize2, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type MouseEvent } from "react";
import { useBlueprints } from "@/components/layout/blueprint-context";
import { Badge, Button } from "@/components/ui";
import { MAX_REFERENCE_PINS } from "@/lib/validators/reference";
import { cn } from "@/lib/utils/cn";
import type { PinAnnotation, ProductCategory } from "@/types";

export interface ReferencePinCanvasProps {
  imageUrl: string;
  title: string;
  category: ProductCategory;
  pins: PinAnnotation[];
  onPinsChange: (next: PinAnnotation[]) => void;
  editable?: boolean;
}

/**
 * Interactive reference preview on a neutral surround (spec 1.1) with
 * aspect-fit toggle and lightweight zone-note pins so makers can mark
 * structural details directly on the image.
 */
export function ReferencePinCanvas({
  imageUrl,
  title,
  category,
  pins,
  onPinsChange,
  editable = true,
}: ReferencePinCanvasProps) {
  const { blueprints } = useBlueprints();
  const [pinMode, setPinMode] = useState(false);
  const [fitMode, setFitMode] = useState<"contain" | "cover">("contain");
  const [selectedPinId, setSelectedPinId] = useState<string | null>(pins[0]?.id ?? null);
  const [pendingPoint, setPendingPoint] = useState<{ x: number; y: number } | null>(null);
  const [draftNote, setDraftNote] = useState("");
  const [draftZoneId, setDraftZoneId] = useState("");

  // Zones come strictly from registered blueprints in this category — never hardcoded.
  const categoryZones = useMemo(() => {
    const matching = blueprints.filter((bp) => bp.category === category);
    const seen = new Set<string>();
    const list: Array<{ id: string; label: string }> = [];
    for (const bp of matching) {
      for (const zone of bp.zones) {
        if (seen.has(zone.id)) continue;
        seen.add(zone.id);
        list.push({ id: zone.id, label: zone.label });
      }
    }
    return list;
  }, [blueprints, category]);

  const zoneLabelById = useMemo(
    () => new Map(categoryZones.map((z) => [z.id, z.label])),
    [categoryZones],
  );

  const handleCanvasClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!editable || !pinMode) return;
    if (pins.length >= MAX_REFERENCE_PINS) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setPendingPoint({ x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) });
    setDraftNote("");
    setDraftZoneId("");
  };

  const confirmPendingPin = () => {
    if (!pendingPoint) return;
    const note = draftNote.trim();
    if (!note) return;
    const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `pin-${Date.now()}`;
    const created: PinAnnotation = {
      id,
      x: pendingPoint.x,
      y: pendingPoint.y,
      note,
      zoneId: draftZoneId || undefined,
    };
    onPinsChange([...pins, created]);
    setSelectedPinId(created.id);
    setPendingPoint(null);
    setDraftNote("");
    setDraftZoneId("");
    setPinMode(false);
  };

  const removePin = (id: string) => {
    const next = pins.filter((p) => p.id !== id);
    onPinsChange(next);
    if (selectedPinId === id) {
      setSelectedPinId(next[0]?.id ?? null);
    }
  };

  const atPinLimit = pins.length >= MAX_REFERENCE_PINS;

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="outline" mono>
            {pins.length} {pins.length === 1 ? "pin" : "pins"}
          </Badge>
          {pinMode && (
            <span className="text-xs font-medium text-accent">Click image to drop a detail pin</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={fitMode === "contain" ? <Maximize2 /> : <Minimize2 />}
            onClick={() => setFitMode((m) => (m === "contain" ? "cover" : "contain"))}
            title={fitMode === "contain" ? "Fill 4:3 frame" : "Show full image aspect"}
          >
            {fitMode === "contain" ? "Full aspect" : "4:3 fill"}
          </Button>
          {editable && (
            <Button
              size="sm"
              variant={pinMode ? "primary" : "secondary"}
              leadingIcon={<Crosshair />}
              disabled={atPinLimit && !pinMode}
              onClick={() => {
                setPinMode((prev) => !prev);
                setPendingPoint(null);
              }}
            >
              {pinMode ? "Cancel pin" : "Add pin"}
            </Button>
          )}
        </div>
      </div>

      {/* Image surface on neutral surround */}
      <div
        onClick={handleCanvasClick}
        className={cn(
          "relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-control)] border border-line bg-swatch-surround/25 select-none",
          pinMode && "cursor-crosshair ring-2 ring-accent/50",
        )}
      >
        <img
          src={imageUrl}
          alt={title}
          draggable={false}
          className={cn(
            "h-full w-full transition-all",
            fitMode === "contain" ? "object-contain" : "object-cover",
          )}
        />

        {/* Existing pins */}
        {pins.map((pin, index) => {
          const active = pin.id === selectedPinId;
          return (
            <button
              key={pin.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedPinId(pin.id);
              }}
              style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}
              aria-label={`Pin ${index + 1}: ${pin.note}`}
              className={cn(
                "absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-surface font-mono text-[11px] font-semibold shadow-soft transition-transform",
                active
                  ? "z-20 scale-115 bg-accent text-on-accent"
                  : "z-10 bg-ink text-surface hover:scale-110",
              )}
            >
              {index + 1}
            </button>
          );
        })}

        {/* Pending pin marker */}
        {pendingPoint && (
          <span
            style={{ left: `${pendingPoint.x * 100}%`, top: `${pendingPoint.y * 100}%` }}
            className="pointer-events-none absolute z-30 flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-surface bg-accent text-on-accent shadow-soft"
          >
            <Plus className="size-3.5" />
          </span>
        )}
      </div>

      {/* Inline form for newly dropped pin */}
      {pendingPoint && editable && (
        <div className="flex flex-col gap-2.5 rounded-[var(--radius-control)] border border-accent/40 bg-accent-soft/25 p-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent">
              New detail pin ({Math.round(pendingPoint.x * 100)}%, {Math.round(pendingPoint.y * 100)}%)
            </span>
          </div>
          <input
            type="text"
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                confirmPendingPin();
              }
            }}
            placeholder='e.g. "Match this brim slope and stitch density"'
            maxLength={160}
            autoFocus
            className="h-9 w-full rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {categoryZones.length > 0 ? (
              <select
                value={draftZoneId}
                onChange={(e) => setDraftZoneId(e.target.value)}
                aria-label="Link pin to blueprint zone"
                className="h-9 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
              >
                <option value="">Optional blueprint zone…</option>
                {categoryZones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-ink-subtle">General silhouette callout</span>
            )}
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => setPendingPoint(null)}>
                Cancel
              </Button>
              <Button size="sm" onClick={confirmPendingPin} disabled={!draftNote.trim()}>
                Place pin
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Pin callout list */}
      {pins.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {pins.map((pin, index) => {
            const active = pin.id === selectedPinId;
            const zoneLabel = pin.zoneId ? zoneLabelById.get(pin.zoneId) ?? pin.zoneId : null;
            return (
              <li
                key={pin.id}
                onClick={() => setSelectedPinId(pin.id)}
                className={cn(
                  "flex items-start justify-between gap-2 rounded-[var(--radius-control)] border px-2.5 py-2 text-xs transition-colors",
                  active
                    ? "border-accent/50 bg-accent-soft/25 text-ink"
                    : "border-line bg-surface-sunken/50 text-ink-muted hover:border-line-strong",
                )}
              >
                <div className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold",
                      active ? "bg-accent text-on-accent" : "bg-ink/85 text-surface",
                    )}
                  >
                    {index + 1}
                  </span>
                  <div className="flex flex-col gap-1">
                    <span className="leading-snug text-ink">{pin.note}</span>
                    {zoneLabel && (
                      <Badge variant="outline" mono className="w-fit text-[10px]">
                        {zoneLabel}
                      </Badge>
                    )}
                  </div>
                </div>
                {editable && (
                  <button
                    type="button"
                    aria-label={`Remove pin ${index + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removePin(pin.id);
                    }}
                    className="rounded p-1 text-ink-subtle hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-ink-subtle">
          No detail pins yet. Click <span className="font-medium text-ink-muted">Add pin</span> to call out a seam, slope, or zone proportion.
        </p>
      )}
    </div>
  );
}
