/* eslint-disable @next/next/no-img-element */
"use client";

import { Check, Images, MapPin, Plus, Sparkles, Star, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, ButtonLink, Card, CardContent, CardHeader, CardTitle, Modal } from "@/components/ui";
import { CATEGORY_META } from "@/data/categories";
import { cn } from "@/lib/utils/cn";
import {
  REFERENCE_ROLES,
  type ProductCategory,
  type ProjectReference,
  type ReferenceImage,
  type ReferenceRole,
} from "@/types";

const ROLE_LABELS: Record<ReferenceRole, string> = {
  silhouette: "Silhouette",
  structure: "Structure",
  detail: "Detail",
  mood: "Mood",
};

export interface ReferenceTrayProps {
  blueprintCategory: ProductCategory;
  allReferences: ReferenceImage[];
  selected: ProjectReference[];
  onChange: (next: ProjectReference[]) => void;
}

/**
 * Reference Tray inside the Studio Composer:
 * lets makers pick 1 primary hero reference plus optional secondary inspiration
 * images and tag each one's role (silhouette / structure / detail / mood).
 */
export function ReferenceTray({
  blueprintCategory,
  allReferences,
  selected,
  onChange,
}: ReferenceTrayProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const refsById = useMemo(() => new Map(allReferences.map((r) => [r.id, r])), [allReferences]);

  // Ensure primary hero reference is identified cleanly.
  const resolved = useMemo(() => {
    const valid = selected
      .map((item) => {
        const ref = refsById.get(item.referenceId);
        return ref ? { item, ref } : null;
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
    valid.sort((a, b) => Number(Boolean(b.item.isPrimary)) - Number(Boolean(a.item.isPrimary)));
    return valid;
  }, [selected, refsById]);

  const primary = resolved[0] ?? null;
  const secondaries = resolved.slice(1);
  const selectedIds = useMemo(() => new Set(selected.map((s) => s.referenceId)), [selected]);

  // Sort library references with matching product category first.
  const sortedLibrary = useMemo(() => {
    return [...allReferences].sort((a, b) => {
      const aMatch = a.category === blueprintCategory ? 1 : 0;
      const bMatch = b.category === blueprintCategory ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [allReferences, blueprintCategory]);

  const toggleReference = (ref: ReferenceImage) => {
    if (selectedIds.has(ref.id)) {
      const remaining = selected.filter((s) => s.referenceId !== ref.id);
      if (remaining.length > 0 && !remaining.some((s) => s.isPrimary)) {
        remaining[0] = { ...remaining[0], isPrimary: true };
      }
      onChange(remaining);
      return;
    }

    const isFirst = selected.length === 0;
    onChange([
      ...selected,
      {
        referenceId: ref.id,
        role: isFirst ? "silhouette" : "detail",
        isPrimary: isFirst,
        pins: ref.pins,
      },
    ]);
  };

  const setPrimary = (referenceId: string) => {
    onChange(
      selected.map((item) => ({
        ...item,
        isPrimary: item.referenceId === referenceId,
      })),
    );
  };

  const updateRole = (referenceId: string, role: ReferenceRole) => {
    onChange(selected.map((item) => (item.referenceId === referenceId ? { ...item, role } : item)));
  };

  const removeReference = (referenceId: string) => {
    const remaining = selected.filter((s) => s.referenceId !== referenceId);
    if (remaining.length > 0 && !remaining.some((s) => s.isPrimary)) {
      remaining[0] = { ...remaining[0], isPrimary: true };
    }
    onChange(remaining);
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base">Reference Tray</CardTitle>
          <p className="text-xs text-ink-muted">1 primary hero + optional secondary cues</p>
        </div>
        <Button size="sm" variant="secondary" leadingIcon={<Plus />} onClick={() => setPickerOpen(true)}>
          {primary ? "Manage" : "Pick"}
        </Button>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {primary ? (
          <div className="overflow-hidden rounded-[var(--radius-control)] border border-accent/40 bg-surface-raised">
            <div className="relative aspect-[4/3] w-full border-b border-line bg-swatch-surround/25">
              <img
                src={primary.ref.imageUrl}
                alt={primary.ref.title}
                className="h-full w-full object-contain"
              />
              <div className="pointer-events-none absolute inset-x-2 top-2 flex items-center justify-between gap-1">
                <Badge variant="accent" mono className="shadow-soft">
                  <Star />
                  Primary Hero
                </Badge>
                {primary.ref.pins.length > 0 && (
                  <Badge variant="neutral" mono className="bg-surface/90 text-ink shadow-soft">
                    <MapPin />
                    {primary.ref.pins.length}
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="line-clamp-1 text-sm font-semibold text-ink">{primary.ref.title}</p>
                <button
                  type="button"
                  aria-label={`Remove ${primary.ref.title}`}
                  onClick={() => removeReference(primary.ref.id)}
                  className="rounded p-1 text-ink-subtle hover:bg-surface-sunken hover:text-danger"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <span className="font-mono uppercase tracking-wider text-ink-subtle">Role</span>
                  <select
                    aria-label={`Role for ${primary.ref.title}`}
                    value={primary.item.role}
                    onChange={(e) => updateRole(primary.ref.id, e.target.value as ReferenceRole)}
                    className="h-7 rounded-md border border-line-strong bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    {REFERENCE_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Swap
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5 rounded-[var(--radius-control)] border border-dashed border-line-strong bg-surface-sunken/40 px-4 py-6 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-surface text-ink-subtle">
              <Images className="size-5" />
            </span>
            <div>
              <p className="text-sm font-medium text-ink">No hero reference selected</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Pick a silhouette photo from your Library to guide proportions.
              </p>
            </div>
            <Button size="sm" variant="primary" leadingIcon={<Plus />} onClick={() => setPickerOpen(true)}>
              Select reference
            </Button>
          </div>
        )}

        {/* Secondary inspiration images */}
        {secondaries.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
              Secondary inspiration ({secondaries.length})
            </p>
            {secondaries.map(({ item, ref }) => (
              <div
                key={ref.id}
                className="flex items-center gap-2.5 rounded-[var(--radius-control)] border border-line bg-surface-raised p-2"
              >
                <div className="size-12 shrink-0 overflow-hidden rounded-md border border-line bg-swatch-surround/25">
                  <img src={ref.imageUrl} alt={ref.title} className="h-full w-full object-contain" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink">{ref.title}</p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <select
                      aria-label={`Role for ${ref.title}`}
                      value={item.role}
                      onChange={(e) => updateRole(ref.id, e.target.value as ReferenceRole)}
                      className="h-6 rounded border border-line bg-surface px-1.5 text-[11px] text-ink-muted focus:border-accent focus:outline-none"
                    >
                      {REFERENCE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setPrimary(ref.id)}
                      className="text-[11px] font-medium text-ink-muted hover:text-accent"
                      title="Promote to primary hero reference"
                    >
                      Set hero
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${ref.title}`}
                  onClick={() => removeReference(ref.id)}
                  className="rounded p-1 text-ink-subtle hover:bg-surface-sunken hover:text-danger"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* Reference Picker Modal */}
      <Modal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title="Select reference images"
        description="Pick a primary hero silhouette and any optional secondary detail or mood references."
        className="w-[min(52rem,calc(100vw-2rem))]"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <ButtonLink href="/library?tab=references" variant="ghost" size="sm">
              Open Reference Library
            </ButtonLink>
            <Button size="sm" onClick={() => setPickerOpen(false)}>
              Done ({selected.length} selected)
            </Button>
          </div>
        }
      >
        {sortedLibrary.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-medium text-ink">Your Reference Library is empty.</p>
            <p className="mt-1 text-xs text-ink-muted">Upload inspiration images in the Library first.</p>
            <ButtonLink href="/library?tab=references" variant="primary" size="sm" className="mt-4">
              Go to Reference Library
            </ButtonLink>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {sortedLibrary.map((ref) => {
              const isSelected = selectedIds.has(ref.id);
              const isPrimary = primary?.ref.id === ref.id;
              const matchesCategory = ref.category === blueprintCategory;
              return (
                <button
                  key={ref.id}
                  type="button"
                  onClick={() => toggleReference(ref)}
                  className={cn(
                    "group flex flex-col overflow-hidden rounded-[var(--radius-control)] border text-left transition-all",
                    isSelected
                      ? "border-accent bg-accent-soft/20 ring-1 ring-accent"
                      : "border-line bg-surface-raised hover:border-line-strong",
                  )}
                >
                  <div className="relative aspect-[4/3] w-full border-b border-line bg-swatch-surround/25">
                    <img src={ref.imageUrl} alt={ref.title} className="h-full w-full object-contain" />
                    <div className="absolute inset-x-2 top-2 flex items-center justify-between">
                      {ref.isSample ? (
                        <Badge variant="warning" mono>
                          <Sparkles />
                          Sample
                        </Badge>
                      ) : (
                        <span />
                      )}
                      {isSelected && (
                        <span className="flex size-6 items-center justify-center rounded-full bg-accent text-on-accent shadow-soft">
                          <Check className="size-3.5" />
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 p-2.5">
                    <p className="line-clamp-1 text-xs font-semibold text-ink">{ref.title}</p>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant={matchesCategory ? "accent" : "outline"} className="text-[10px]">
                        {CATEGORY_META[ref.category].label}
                      </Badge>
                      {isPrimary && (
                        <Badge variant="kraft" mono className="text-[10px]">
                          Hero
                        </Badge>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Modal>
    </Card>
  );
}
