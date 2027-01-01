"use client";

import { Layers, RotateCcw, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, EmptyState, useToast } from "@/components/ui";
import { MATERIAL_TYPE_META } from "@/data/materials";
import { cn } from "@/lib/utils/cn";
import { MATERIAL_TYPES, type MaterialStockStatus, type MaterialSwatch, type MaterialType } from "@/types";
import { MaterialCard } from "./material-card";
import { MaterialDetailModal } from "./material-detail-modal";
import { MaterialUploadForm } from "./material-upload-form";

export type MaterialTypeFilter = "all" | MaterialType;

export interface MaterialsPanelProps {
  initialMaterials: MaterialSwatch[];
  initialMaterialType?: MaterialTypeFilter;
  onCountChange?: (count: number) => void;
}

const CORE_FILTER_TYPES: MaterialType[] = [
  "fabric",
  "canvas",
  "denim",
  "lining",
  "interfacing",
  "trim",
  "thread",
  "wood-veneer",
  "ceramic",
  "glaze",
  "stone",
  "hardware",
];

/**
 * Full Materials-on-Hand Library view: photo upload with auto color extraction,
 * URL-synced Material Type filter chips, search, tactile swatch grid, quick
 * Low / Out-of-Stock toggles, and edit/delete modal.
 */
export function MaterialsPanel({
  initialMaterials,
  initialMaterialType = "all",
  onCountChange,
}: MaterialsPanelProps) {
  const { toast } = useToast();
  const [materials, setMaterials] = useState<MaterialSwatch[]>(initialMaterials);
  const [selectedType, setSelectedType] = useState<MaterialTypeFilter>(initialMaterialType);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMaterial, setActiveMaterial] = useState<MaterialSwatch | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const syncTypeToUrl = (next: MaterialTypeFilter) => {
    setSelectedType(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", "materials");
    if (next === "all") url.searchParams.delete("materialType");
    else url.searchParams.set("materialType", next);
    window.history.replaceState(null, "", url);
  };

  const countsByType = useMemo(() => {
    const counts = new Map<MaterialType, number>();
    for (const item of materials) {
      counts.set(item.materialType, (counts.get(item.materialType) ?? 0) + 1);
    }
    return counts;
  }, [materials]);

  // Show every Material Type currently in inventory (plus selectedType if filtered) first, then core craft types.
  const filterChipTypes = useMemo(() => {
    const set = new Set<MaterialType>();
    for (const item of materials) set.add(item.materialType);
    if (selectedType !== "all") set.add(selectedType);
    for (const core of CORE_FILTER_TYPES) set.add(core);
    const ordered = [...set].sort((a, b) => {
      const ca = countsByType.get(a) ?? 0;
      const cb = countsByType.get(b) ?? 0;
      if ((ca > 0) !== (cb > 0)) return ca > 0 ? -1 : 1;
      return MATERIAL_TYPES.indexOf(a) - MATERIAL_TYPES.indexOf(b);
    });
    return ordered;
  }, [materials, selectedType, countsByType]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return materials.filter((item) => {
      if (selectedType !== "all" && item.materialType !== selectedType) return false;
      if (!q) return true;
      if (item.name.toLowerCase().includes(q)) return true;
      if (item.textureNotes.toLowerCase().includes(q)) return true;
      if (MATERIAL_TYPE_META[item.materialType].label.toLowerCase().includes(q)) return true;
      if (item.finish.toLowerCase().includes(q)) return true;
      if (
        item.colorPalette.some(
          (c) => c.hex.toLowerCase().includes(q) || c.name?.toLowerCase().includes(q),
        )
      ) {
        return true;
      }
      return false;
    });
  }, [materials, selectedType, searchQuery]);

  const handleCreated = (created: MaterialSwatch) => {
    const next = [created, ...materials];
    setMaterials(next);
    onCountChange?.(next.length);
  };

  const handleUpdated = (updated: MaterialSwatch) => {
    const next = materials.map((item) => (item.id === updated.id ? updated : item));
    setMaterials(next);
    if (activeMaterial?.id === updated.id) {
      setActiveMaterial(updated);
    }
  };

  const handleDeleted = (deletedId: string) => {
    const next = materials.filter((item) => item.id !== deletedId);
    setMaterials(next);
    onCountChange?.(next.length);
    setActiveMaterial(null);
  };

  const handleToggleStock = async (material: MaterialSwatch, nextStatus: MaterialStockStatus) => {
    if (togglingId === material.id) return;
    setTogglingId(material.id);
    try {
      const response = await fetch(`/api/materials/${encodeURIComponent(material.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stockStatus: nextStatus }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        material?: MaterialSwatch;
        error?: string;
      };
      if (!response.ok || !payload.material) {
        throw new Error(payload.error || "Could not update stock status.");
      }
      handleUpdated(payload.material);
      const label =
        nextStatus === "out-of-stock"
          ? "Marked out of stock"
          : nextStatus === "low"
            ? "Marked low stock"
            : "Marked back in stock";
      toast({ title: label, description: material.name });
    } catch (err) {
      toast({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not update stock status.",
        variant: "error",
      });
    } finally {
      setTogglingId(null);
    }
  };

  const hasFilters = selectedType !== "all" || searchQuery.trim().length > 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Photo upload + auto color extraction */}
      <MaterialUploadForm
        defaultMaterialType={selectedType === "all" ? undefined : selectedType}
        onCreated={handleCreated}
      />

      {/* Search + Material Type filter chips */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
            Filter by material type
          </p>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, color, finish, notes…"
              aria-label="Search materials on hand"
              className="h-10 w-full rounded-[var(--radius-control)] border border-line-strong bg-surface-raised pl-9 pr-8 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear material search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter materials by material type"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={selectedType === "all"}
            onClick={() => syncTypeToUrl("all")}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
              selectedType === "all"
                ? "border-accent bg-accent text-on-accent"
                : "border-line-strong bg-surface-raised text-ink-muted hover:text-ink",
            )}
          >
            All
            <span
              className={cn(
                "font-mono text-[11px]",
                selectedType === "all" ? "text-on-accent/85" : "text-ink-subtle",
              )}
            >
              {materials.length}
            </span>
          </button>

          {filterChipTypes.map((typeId) => {
            const count = countsByType.get(typeId) ?? 0;
            const active = selectedType === typeId;
            return (
              <button
                key={typeId}
                type="button"
                aria-pressed={active}
                onClick={() => syncTypeToUrl(typeId)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                  active
                    ? "border-accent bg-accent text-on-accent"
                    : count > 0
                      ? "border-line-strong bg-surface-raised text-ink-muted hover:text-ink"
                      : "border-line bg-surface-sunken/50 text-ink-subtle hover:border-line-strong hover:text-ink-muted",
                )}
              >
                {MATERIAL_TYPE_META[typeId].label}
                <span
                  className={cn(
                    "font-mono text-[11px]",
                    active ? "text-on-accent/85" : "text-ink-subtle",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active filter summary */}
      {hasFilters && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <span>
            Showing{" "}
            <Badge variant="outline" mono>
              {filtered.length}
            </Badge>{" "}
            of {materials.length} material{materials.length === 1 ? "" : "s"}
          </span>
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={<RotateCcw />}
            onClick={() => {
              syncTypeToUrl("all");
              setSearchQuery("");
            }}
          >
            Reset filters
          </Button>
        </div>
      )}

      {/* Swatch grid / empty states */}
      {materials.length === 0 ? (
        <EmptyState
          icon={<Layers />}
          title="No materials on hand yet"
          description="Photograph fabrics, interfacing, veneers, glazes, or hardware above to capture dominant colors and quantities."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search />}
          title="No matching materials"
          description="Try another Material Type filter or clear your search term."
          action={
            <Button
              variant="secondary"
              leadingIcon={<RotateCcw />}
              onClick={() => {
                syncTypeToUrl("all");
                setSearchQuery("");
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((mat) => (
            <MaterialCard
              key={mat.id}
              material={mat}
              onSelect={setActiveMaterial}
              onToggleStock={handleToggleStock}
              busy={togglingId === mat.id}
            />
          ))}
        </div>
      )}

      {/* Edit / Delete modal */}
      <MaterialDetailModal
        material={activeMaterial}
        onClose={() => setActiveMaterial(null)}
        onUpdated={handleUpdated}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
