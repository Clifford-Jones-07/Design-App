/* eslint-disable @next/next/no-img-element */
"use client";

import { AlertTriangle, Check, CheckCircle2, Layers, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, ButtonLink, Card, CardContent, CardHeader, CardTitle, Modal } from "@/components/ui";
import { formatQuantity, MATERIAL_FINISH_LABELS, MATERIAL_TYPE_META } from "@/data/materials";
import { isMaterialCompatibleWithZone } from "@/lib/composer";
import { cn } from "@/lib/utils/cn";
import type { BlueprintZone, MaterialSwatch, ProductBlueprint, ZoneMaterialMapping } from "@/types";

export interface ZoneAssignmentBoardProps {
  blueprint: ProductBlueprint;
  allMaterials: MaterialSwatch[];
  zoneMaterials: ZoneMaterialMapping[];
  onChange: (next: ZoneMaterialMapping[]) => void;
  /** When true, highlights unassigned required zones in danger styling. */
  highlightMissing?: boolean;
}

/**
 * Dynamic blueprint-driven Zone Assignment Board.
 * Renders every zone declared in the active ProductBlueprint and lets makers
 * assign/swap MaterialSwatches with compatibility filtering & soft mismatch flags.
 */
export function ZoneAssignmentBoard({
  blueprint,
  allMaterials,
  zoneMaterials,
  onChange,
  highlightMissing = false,
}: ZoneAssignmentBoardProps) {
  const [pickingZone, setPickingZone] = useState<BlueprintZone | null>(null);
  const [showIncompatible, setShowIncompatible] = useState(false);

  const materialsById = useMemo(() => new Map(allMaterials.map((m) => [m.id, m])), [allMaterials]);
  const mappingByZone = useMemo(() => new Map(zoneMaterials.map((m) => [m.zoneId, m])), [zoneMaterials]);

  const requiredZones = blueprint.zones.filter((z) => z.required);
  const filledRequiredCount = requiredZones.filter((z) => {
    const m = mappingByZone.get(z.id);
    return Boolean(m && materialsById.has(m.materialId));
  }).length;

  const assignMaterial = (zoneId: string, materialId: string) => {
    const existing = mappingByZone.get(zoneId);
    const filtered = zoneMaterials.filter((m) => m.zoneId !== zoneId);
    onChange([...filtered, { zoneId, materialId, notes: existing?.notes }]);
    setPickingZone(null);
  };

  const clearZone = (zoneId: string) => {
    onChange(zoneMaterials.filter((m) => m.zoneId !== zoneId));
  };

  const updateZoneNotes = (zoneId: string, notes: string) => {
    onChange(zoneMaterials.map((m) => (m.zoneId === zoneId ? { ...m, notes } : m)));
  };

  const pickerMaterials = useMemo(() => {
    if (!pickingZone) return { compatible: [] as MaterialSwatch[], other: [] as MaterialSwatch[] };
    const compatible: MaterialSwatch[] = [];
    const other: MaterialSwatch[] = [];
    for (const mat of allMaterials) {
      if (isMaterialCompatibleWithZone(mat, pickingZone)) compatible.push(mat);
      else other.push(mat);
    }
    return { compatible, other };
  }, [allMaterials, pickingZone]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">Zone Assignment Board</CardTitle>
          <Badge
            variant={filledRequiredCount === requiredZones.length ? "success" : "accent"}
            mono
          >
            {filledRequiredCount}/{requiredZones.length} req
          </Badge>
        </div>
        <p className="text-xs text-ink-muted">
          Zones loaded from the {blueprint.name} blueprint
        </p>
      </CardHeader>

      <CardContent>
        <ul className="space-y-2.5">
          {blueprint.zones.map((zone) => {
            const assignment = mappingByZone.get(zone.id);
            const material = assignment ? materialsById.get(assignment.materialId) : undefined;
            const compatible = material ? isMaterialCompatibleWithZone(material, zone) : true;
            const isMissingError = highlightMissing && zone.required && !material;

            return (
              <li
                key={zone.id}
                data-zone-id={zone.id}
                className={cn(
                  "rounded-[var(--radius-control)] border p-3 transition-colors",
                  isMissingError
                    ? "border-danger bg-danger-soft/35"
                    : material && !compatible
                      ? "border-warning/60 bg-warning-soft/20"
                      : material
                        ? "border-line-strong bg-surface-raised"
                        : "border-line bg-surface-raised/80",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{zone.label}</p>
                    <p className="font-mono text-[11px] text-ink-subtle">
                      {zone.compatibleMaterialTypes.join(" · ")}
                      {zone.estimatedQuantity
                        ? ` · ~${zone.estimatedQuantity.amount} ${zone.estimatedQuantity.unit}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Badge variant="neutral" className="capitalize">
                      {zone.role}
                    </Badge>
                    {zone.required &&
                      (material ? (
                        <Badge variant="success" mono>
                          <CheckCircle2 />
                          Req
                        </Badge>
                      ) : (
                        <Badge variant={isMissingError ? "danger" : "accent"} mono>
                          Req
                        </Badge>
                      ))}
                  </div>
                </div>

                {material ? (
                  <div className="mt-2.5 flex flex-col gap-2">
                    <div className="flex items-center gap-2.5 rounded-md border border-line bg-surface p-2">
                      <div className="relative size-11 shrink-0 overflow-hidden rounded border border-line bg-swatch-surround/30">
                        <img
                          src={material.thumbnailUrl ?? material.photoUrl}
                          alt={material.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">{material.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span className="font-mono text-[10px] text-ink-muted">
                            {MATERIAL_TYPE_META[material.materialType].label} ·{" "}
                            {MATERIAL_FINISH_LABELS[material.finish]}
                          </span>
                          <span className="font-mono text-[10px] text-ink-subtle">
                            · {formatQuantity(material.quantityOnHand, material.unit)}
                          </span>
                        </div>
                        {material.colorPalette.length > 0 && (
                          <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full border border-line/60">
                            {material.colorPalette.map((c, idx) => (
                              <span
                                key={`${c.hex}-${idx}`}
                                style={{
                                  backgroundColor: c.hex,
                                  flexGrow: Math.max(c.weight ?? 0.2, 0.1),
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowIncompatible(false);
                            setPickingZone(zone);
                          }}
                          aria-label={`Swap material for ${zone.label}`}
                          className="inline-flex h-6 items-center gap-1 rounded border border-line-strong bg-surface-raised px-2 text-[11px] font-medium text-ink-muted hover:text-ink"
                        >
                          <RefreshCw className="size-3" />
                          Swap
                        </button>
                        <button
                          type="button"
                          onClick={() => clearZone(zone.id)}
                          aria-label={`Clear material for ${zone.label}`}
                          className="inline-flex h-6 items-center justify-center rounded px-2 text-[11px] text-ink-subtle hover:bg-danger-soft hover:text-danger"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    </div>

                    {!compatible && (
                      <p className="flex items-start gap-1.5 text-[11px] text-warning">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                        <span>
                          Soft mismatch: {MATERIAL_TYPE_META[material.materialType].label} isn&apos;t in this
                          zone&apos;s typical {zone.compatibleMaterialTypes.join("/")} types.
                        </span>
                      </p>
                    )}

                    <input
                      type="text"
                      value={assignment?.notes ?? ""}
                      onChange={(e) => updateZoneNotes(zone.id, e.target.value)}
                      placeholder={`Optional ${zone.label.toLowerCase()} note…`}
                      aria-label={`Notes for ${zone.label}`}
                      maxLength={400}
                      className="h-8 w-full rounded-md border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowIncompatible(false);
                      setPickingZone(zone);
                    }}
                    className={cn(
                      "mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-dashed text-xs font-medium transition-colors",
                      isMissingError
                        ? "border-danger text-danger hover:bg-danger-soft/50"
                        : "border-line-strong text-ink-muted hover:border-accent hover:text-accent",
                    )}
                  >
                    <Plus className="size-3.5" />
                    Assign {zone.label} swatch
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>

      {/* Material Swatch Picker Modal */}
      <Modal
        open={pickingZone !== null}
        onOpenChange={(open) => {
          if (!open) setPickingZone(null);
        }}
        title={pickingZone ? `Assign material · ${pickingZone.label}` : "Assign material"}
        description={
          pickingZone
            ? `Recommended types: ${pickingZone.compatibleMaterialTypes.join(", ")}. ${pickingZone.notes}`
            : undefined
        }
        className="w-[min(52rem,calc(100vw-2rem))]"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <ButtonLink href="/library?tab=materials" variant="ghost" size="sm">
              Open Materials Library
            </ButtonLink>
            <Button size="sm" variant="secondary" onClick={() => setPickingZone(null)}>
              Close
            </Button>
          </div>
        }
      >
        {pickingZone && (
          <div className="flex flex-col gap-4">
            {pickerMaterials.compatible.length === 0 ? (
              <div className="rounded-[var(--radius-control)] border border-dashed border-line-strong bg-surface-sunken/40 p-4 text-center">
                <p className="text-sm font-medium text-ink">
                  No directly compatible ({pickingZone.compatibleMaterialTypes.join(" / ")}) swatches on hand yet.
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Add one in your Materials Library, or toggle &ldquo;Show all materials&rdquo; below to test an
                  experimental material (flagged as a soft mismatch).
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {pickerMaterials.compatible.map((mat) => (
                  <SwatchOptionCard
                    key={mat.id}
                    material={mat}
                    selected={mappingByZone.get(pickingZone.id)?.materialId === mat.id}
                    compatible
                    onPick={() => assignMaterial(pickingZone.id, mat.id)}
                  />
                ))}
              </div>
            )}

            {pickerMaterials.other.length > 0 && (
              <div className="border-t border-line pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                    Other craft materials ({pickerMaterials.other.length})
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    leadingIcon={<Layers />}
                    onClick={() => setShowIncompatible((v) => !v)}
                  >
                    {showIncompatible ? "Hide non-matching" : "Show all materials"}
                  </Button>
                </div>

                {showIncompatible && (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                    {pickerMaterials.other.map((mat) => (
                      <SwatchOptionCard
                        key={mat.id}
                        material={mat}
                        selected={mappingByZone.get(pickingZone.id)?.materialId === mat.id}
                        compatible={false}
                        onPick={() => assignMaterial(pickingZone.id, mat.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </Card>
  );
}

function SwatchOptionCard({
  material,
  selected,
  compatible,
  onPick,
}: {
  material: MaterialSwatch;
  selected: boolean;
  compatible: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      className={cn(
        "flex flex-col overflow-hidden rounded-[var(--radius-control)] border text-left transition-all",
        selected
          ? "border-accent bg-accent-soft/20 ring-1 ring-accent"
          : "border-line bg-surface-raised hover:border-line-strong",
      )}
    >
      <div className="relative aspect-[4/3] w-full bg-swatch-surround/30">
        <img
          src={material.thumbnailUrl ?? material.photoUrl}
          alt={material.name}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-x-2 top-2 flex items-center justify-between">
          {material.isSample ? (
            <Badge variant="warning" mono>
              <Sparkles />
              Sample
            </Badge>
          ) : (
            <span />
          )}
          {selected && (
            <span className="flex size-6 items-center justify-center rounded-full bg-accent text-on-accent shadow-soft">
              <Check className="size-3.5" />
            </span>
          )}
        </div>
      </div>

      <div className="flex h-2 w-full border-y border-line bg-swatch-surround/25">
        {material.colorPalette.map((c, idx) => (
          <span
            key={`${c.hex}-${idx}`}
            style={{ backgroundColor: c.hex, flexGrow: Math.max(c.weight ?? 0.2, 0.1) }}
          />
        ))}
      </div>

      <div className="flex flex-col gap-1.5 p-2.5">
        <p className="line-clamp-1 text-xs font-semibold text-ink">{material.name}</p>
        <div className="flex flex-wrap items-center gap-1">
          <Badge variant={compatible ? "outline" : "warning"} className="text-[10px]">
            {MATERIAL_TYPE_META[material.materialType].label}
          </Badge>
          <Badge variant="neutral" mono className="text-[10px]">
            {formatQuantity(material.quantityOnHand, material.unit)}
          </Badge>
        </div>
        {!compatible && (
          <span className="text-[10px] text-warning">Soft mismatch for this zone</span>
        )}
      </div>
    </button>
  );
}
