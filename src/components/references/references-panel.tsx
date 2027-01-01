"use client";

import { Images, RotateCcw, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useBlueprints } from "@/components/layout/blueprint-context";
import { CategoryIcon } from "@/components/layout/category-icon";
import { Badge, Button, EmptyState } from "@/components/ui";
import { CATEGORY_META } from "@/data/categories";
import { cn } from "@/lib/utils/cn";
import { PRODUCT_CATEGORIES, type ProductCategory, type ReferenceImage } from "@/types";
import { ReferenceCard } from "./reference-card";
import { ReferenceDetailModal } from "./reference-detail-modal";
import { ReferenceUploadZone } from "./reference-upload-zone";

export interface ReferencesPanelProps {
  initialReferences: ReferenceImage[];
  onCountChange?: (count: number) => void;
}

type CategoryFilter = "all" | ProductCategory;

/**
 * Full Reference Image Library experience: multi-file upload, blueprint-driven
 * category filter, live search, tactile grid view, and detail/pin/edit modal.
 */
export function ReferencesPanel({ initialReferences, onCountChange }: ReferencesPanelProps) {
  const { blueprints } = useBlueprints();
  const [references, setReferences] = useState<ReferenceImage[]>(initialReferences);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [activeReference, setActiveReference] = useState<ReferenceImage | null>(null);

  const handleUploaded = (created: ReferenceImage[]) => {
    const next = [...created, ...references];
    setReferences(next);
    onCountChange?.(next.length);
  };

  const handleUpdated = (updated: ReferenceImage) => {
    const next = references.map((item) => (item.id === updated.id ? updated : item));
    setReferences(next);
    setActiveReference(updated);
  };

  const handleDeleted = (deletedId: string) => {
    const next = references.filter((item) => item.id !== deletedId);
    setReferences(next);
    onCountChange?.(next.length);
    setActiveReference(null);
  };

  const categoryOrder = useMemo(() => {
    const activeSet = new Set(blueprints.map((bp) => bp.category));
    return [...PRODUCT_CATEGORIES].sort((a, b) => Number(activeSet.has(b)) - Number(activeSet.has(a)));
  }, [blueprints]);

  const countsByCategory = useMemo(() => {
    const counts: Record<ProductCategory, number> = {
      headwear: 0,
      apparel: 0,
      "furniture-decor": 0,
    };
    for (const ref of references) {
      counts[ref.category] = (counts[ref.category] ?? 0) + 1;
    }
    return counts;
  }, [references]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return references.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) return false;
      if (!q) return true;
      if (item.title.toLowerCase().includes(q)) return true;
      if (item.silhouetteNotes.toLowerCase().includes(q)) return true;
      if (item.tags.some((t) => t.toLowerCase().includes(q))) return true;
      if (item.pins.some((p) => p.note.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [references, searchQuery, selectedCategory]);

  const hasFilters = selectedCategory !== "all" || searchQuery.trim().length > 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Drag-and-drop & click/camera upload */}
      <ReferenceUploadZone
        defaultCategory={selectedCategory === "all" ? undefined : selectedCategory}
        onUploaded={handleUploaded}
      />

      {/* Search + Category filter toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Category pills */}
        <div role="group" aria-label="Filter references by product category" className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
              selectedCategory === "all"
                ? "border-accent bg-accent text-on-accent"
                : "border-line-strong bg-surface-raised text-ink-muted hover:text-ink",
            )}
          >
            All
            <span
              className={cn(
                "font-mono text-[11px]",
                selectedCategory === "all" ? "text-on-accent/85" : "text-ink-subtle",
              )}
            >
              {references.length}
            </span>
          </button>

          {categoryOrder.map((catId) => {
            const meta = CATEGORY_META[catId];
            const active = selectedCategory === catId;
            return (
              <button
                key={catId}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(catId)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors [&_svg]:size-3.5",
                  active
                    ? "border-accent bg-accent text-on-accent"
                    : "border-line-strong bg-surface-raised text-ink-muted hover:text-ink",
                )}
              >
                <CategoryIcon icon={meta.icon} />
                {meta.label}
                <span
                  className={cn(
                    "font-mono text-[11px]",
                    active ? "text-on-accent/85" : "text-ink-subtle",
                  )}
                >
                  {countsByCategory[catId]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search input */}
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search titles, tags, notes…"
            aria-label="Search reference images"
            className="h-10 w-full rounded-[var(--radius-control)] border border-line-strong bg-surface-raised pl-9 pr-8 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Results count summary when filtering */}
      {hasFilters && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <span>
            Showing <Badge variant="outline" mono>{filtered.length}</Badge> of {references.length} reference
            {references.length === 1 ? "" : "s"}
          </span>
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={<RotateCcw />}
            onClick={() => {
              setSelectedCategory("all");
              setSearchQuery("");
            }}
          >
            Reset filters
          </Button>
        </div>
      )}

      {/* Grid / empty states */}
      {references.length === 0 ? (
        <EmptyState
          icon={<Images />}
          title="No reference images yet"
          description="Drop inspiration photos above to start collecting silhouettes, proportions, and construction details."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search />}
          title="No matching references"
          description="Try a different search term or clear your active category filter."
          action={
            <Button
              variant="secondary"
              leadingIcon={<RotateCcw />}
              onClick={() => {
                setSelectedCategory("all");
                setSearchQuery("");
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((ref) => (
            <ReferenceCard key={ref.id} reference={ref} onSelect={setActiveReference} />
          ))}
        </div>
      )}

      {/* Detail / pin / edit / delete modal */}
      <ReferenceDetailModal
        reference={activeReference}
        onClose={() => setActiveReference(null)}
        onUpdated={handleUpdated}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
