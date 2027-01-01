/* eslint-disable @next/next/no-img-element */
"use client";

import { ArrowRight, CheckCircle2, Columns2, CopyPlus, FileSpreadsheet, RotateCw, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, ButtonLink, Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui";
import { MATERIAL_FINISH_LABELS } from "@/data/materials";
import { compareDraftVersions, CURATION_STATUS_LABELS, type ZoneDiffItem } from "@/lib/drafts";
import { cn } from "@/lib/utils/cn";
import type {
  DesignDraft,
  DesignProject,
  MaterialSwatch,
  ProductBlueprint,
  ReferenceImage,
} from "@/types";

export interface DraftCompareViewProps {
  drafts: DesignDraft[];
  projectsById: Map<string, DesignProject>;
  blueprintsById: Map<string, ProductBlueprint>;
  referencesById: Map<string, ReferenceImage>;
  materialsById: Map<string, MaterialSwatch>;
  initialPair?: [string, string] | null;
  onInspectDraft: (draft: DesignDraft) => void;
  onOpenSpecSheet: (draft: DesignDraft) => void;
}

/**
 * Side-by-Side Comparison View: compare any two draft versions (e.g. v1 vs v2)
 * with synchronized angle viewing and a highlighted diff list of changed zones,
 * materials, style settings, references, and maker notes.
 */
function computeDefaultPair(drafts: DesignDraft[], initialPair?: [string, string] | null): [string, string] {
  if (initialPair && drafts.some((d) => d.id === initialPair[0]) && drafts.some((d) => d.id === initialPair[1])) {
    return initialPair;
  }
  const byProject = new Map<string, DesignDraft[]>();
  for (const d of drafts) {
    const list = byProject.get(d.projectId) ?? [];
    list.push(d);
    byProject.set(d.projectId, list);
  }
  for (const list of byProject.values()) {
    if (list.length >= 2) {
      const asc = [...list].sort((a, b) => a.version - b.version);
      return [asc[asc.length - 2].id, asc[asc.length - 1].id];
    }
  }
  return [drafts[0]?.id ?? "", drafts[1]?.id ?? drafts[0]?.id ?? ""];
}

export function DraftCompareView({
  drafts,
  projectsById,
  blueprintsById,
  referencesById,
  materialsById,
  initialPair,
  onInspectDraft,
  onOpenSpecSheet,
}: DraftCompareViewProps) {
  const defaultPair = computeDefaultPair(drafts, initialPair);

  const [leftId, setLeftId] = useState<string>(defaultPair[0]);
  const [rightId, setRightId] = useState<string>(defaultPair[1]);
  const [angleId, setAngleId] = useState<string | null>(null);

  const effectiveLeft = drafts.find((d) => d.id === leftId) ?? drafts.find((d) => d.id === defaultPair[0]) ?? null;
  const effectiveRight = drafts.find((d) => d.id === rightId) ?? drafts.find((d) => d.id === defaultPair[1]) ?? null;

  const projectForBlueprint = effectiveLeft ? projectsById.get(effectiveLeft.projectId) : null;
  const blueprint = projectForBlueprint ? (blueprintsById.get(projectForBlueprint.blueprintId) ?? null) : null;

  const diff = useMemo(() => {
    if (!effectiveLeft || !effectiveRight) return null;
    return compareDraftVersions(effectiveLeft, effectiveRight, blueprint, materialsById, referencesById);
  }, [effectiveLeft, effectiveRight, blueprint, materialsById, referencesById]);

  if (drafts.length < 2) {
    return (
      <EmptyState
        icon={<Columns2 />}
        title="Generate at least two versions to compare"
        description="Use Duplicate & Tweak in Studio on any draft to swap a material and generate v2, then compare them side by side here."
        action={
          <ButtonLink href="/studio" leadingIcon={<Sparkles />}>
            Open Studio
          </ButtonLink>
        }
      />
    );
  }

  // Shared angles across both versions for synchronized comparison
  const sharedAngleIds =
    effectiveLeft && effectiveRight
      ? effectiveLeft.turnaroundFrames
          .map((f) => f.angleId)
          .filter((id) => effectiveRight.turnaroundFrames.some((f) => f.angleId === id))
      : [];
  const angleLabels = new Map((blueprint?.defaultViewAngles ?? []).map((a) => [a.id, a.label]));

  const formatOptionLabel = (d: DesignDraft) => {
    const title = projectsById.get(d.projectId)?.title ?? "Project";
    return `${title} · v${d.version} (${CURATION_STATUS_LABELS[d.curationStatus]})`;
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Version selector bar */}
      <div className="grid gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 md:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
            Version A (Left)
          </span>
          <select
            aria-label="Select Version A"
            value={effectiveLeft?.id ?? ""}
            onChange={(e) => setLeftId(e.target.value)}
            className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
          >
            {drafts.map((d) => (
              <option key={d.id} value={d.id}>
                {formatOptionLabel(d)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
            Version B (Right)
          </span>
          <select
            aria-label="Select Version B"
            value={effectiveRight?.id ?? ""}
            onChange={(e) => setRightId(e.target.value)}
            className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
          >
            {drafts.map((d) => (
              <option key={d.id} value={d.id}>
                {formatOptionLabel(d)}
              </option>
            ))}
          </select>
        </label>

        {sharedAngleIds.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3 md:col-span-2">
            <RotateCw className="size-3.5 text-ink-subtle" />
            <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
              Synced angle:
            </span>
            {sharedAngleIds.map((id) => {
              const active = (angleId ?? sharedAngleIds[0]) === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAngleId(id)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors",
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line-strong bg-surface-raised text-ink-muted hover:text-ink",
                  )}
                >
                  {angleLabels.get(id) ?? id}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Side-by-side preview frames */}
      {effectiveLeft && effectiveRight && (
        <div className="grid gap-4 md:grid-cols-2">
          {[
            { label: "Version A", draft: effectiveLeft },
            { label: "Version B", draft: effectiveRight },
          ].map(({ label, draft }) => {
            const frame =
              (angleId ? draft.turnaroundFrames.find((f) => f.angleId === angleId) : null) ??
              draft.turnaroundFrames[0];
            const imageUrl = frame?.imageUrl ?? draft.outputImageUrl;
            const proj = projectsById.get(draft.projectId);
            return (
              <Card key={`${label}-${draft.id}`} className="overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="accent" mono>
                      v{draft.version}
                    </Badge>
                    <span className="truncate text-sm font-semibold text-ink">
                      {proj?.title ?? "Project"}
                    </span>
                  </div>
                  <Badge variant="outline">{CURATION_STATUS_LABELS[draft.curationStatus]}</Badge>
                </div>
                <div className="bg-swatch-surround/25 p-3">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt={`${proj?.title ?? "Draft"} v${draft.version}`}
                      className="block w-full rounded-md border border-line bg-surface object-contain"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center text-xs text-ink-subtle">
                      No preview
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5">
                  <span className="font-mono text-[11px] text-ink-subtle">
                    {draft.stylePreset.renderMode} · {draft.stylePreset.creativeFreedom}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => onInspectDraft(draft)}>
                      Audit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      leadingIcon={<FileSpreadsheet />}
                      onClick={() => onOpenSpecSheet(draft)}
                    >
                      Spec
                    </Button>
                    <ButtonLink
                      href={`/studio?fromDraft=${encodeURIComponent(draft.id)}`}
                      size="sm"
                      variant="secondary"
                      leadingIcon={<CopyPlus />}
                    >
                      Tweak
                    </ButtonLink>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Highlighted Diff List */}
      {diff && effectiveLeft && effectiveRight && (
        <Card data-testid="comparison-diff-card">
          <CardHeader className="flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                Changes from v{effectiveLeft.version} → v{effectiveRight.version}
              </CardTitle>
              <p className="text-xs text-ink-muted">
                Zones, material swatches, and draft settings that differ between these two versions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={diff.changedZones.length > 0 ? "accent" : "success"} mono>
                {diff.changedZones.length} zone{diff.changedZones.length === 1 ? "" : "s"} changed
              </Badge>
              <Badge variant={diff.changedStyles.length > 0 ? "warning" : "neutral"} mono>
                {diff.changedStyles.length} setting{diff.changedStyles.length === 1 ? "" : "s"} changed
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {diff.totalChanges === 0 ? (
              <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-success/35 bg-success-soft/40 px-4 py-3 text-sm text-success">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>Identical zone materials, references, style settings, and maker notes.</span>
              </div>
            ) : (
              <>
                {/* Changed zones highlighted */}
                {diff.changedZones.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
                      Changed Zones ({diff.changedZones.length})
                    </p>
                    <ul data-testid="changed-zones-list" className="space-y-2.5">
                      {diff.changedZones.map((item) => (
                        <ChangedZoneRow
                          key={item.zone.id}
                          item={item}
                          vA={effectiveLeft.version}
                          vB={effectiveRight.version}
                        />
                      ))}
                    </ul>
                  </div>
                )}

                {/* Changed style settings */}
                {diff.changedStyles.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-warning">
                      Changed Draft Settings ({diff.changedStyles.length})
                    </p>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {diff.changedStyles.map((s) => (
                        <li
                          key={s.field}
                          className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-warning/40 bg-warning-soft/35 px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-ink">{s.label}</span>
                          <span className="flex items-center gap-1.5 font-mono text-[11px]">
                            <span className="text-ink-muted">{s.valueA}</span>
                            <ArrowRight className="size-3 text-accent" />
                            <span className="font-semibold text-ink">{s.valueB}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Maker notes diff */}
                {diff.notesChanged && (
                  <div className="flex flex-col gap-1.5">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                      Maker Notes Changed
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-[var(--radius-control)] border border-line bg-surface-sunken/50 p-2.5 text-xs">
                        <span className="font-mono text-[10px] text-ink-subtle">v{effectiveLeft.version}</span>
                        <p className="mt-0.5 text-ink-muted">{effectiveLeft.notes || "—"}</p>
                      </div>
                      <div className="rounded-[var(--radius-control)] border border-accent/35 bg-accent-soft/20 p-2.5 text-xs">
                        <span className="font-mono text-[10px] text-accent">v{effectiveRight.version}</span>
                        <p className="mt-0.5 text-ink">{effectiveRight.notes || "—"}</p>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Subdued unchanged zones summary */}
            {diff.unchangedZones.length > 0 && (
              <div className="border-t border-line pt-3">
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                  Unchanged Zones ({diff.unchangedZones.length})
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {diff.unchangedZones.map((item) => (
                    <Badge key={item.zone.id} variant="neutral">
                      {item.zone.label}: {item.materialA ? item.materialA.name : "Unassigned"}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function ChangedZoneRow({ item, vA, vB }: { item: ZoneDiffItem; vA: number; vB: number }) {
  const kindLabel =
    item.kind === "swapped"
      ? "Material swapped"
      : item.kind === "added"
        ? "Material added"
        : item.kind === "removed"
          ? "Material removed"
          : "Zone note updated";

  return (
    <li
      data-changed-zone={item.zone.id}
      className="rounded-[var(--radius-control)] border border-accent/45 bg-accent-soft/20 p-3.5"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink">{item.zone.label}</span>
        <Badge variant="accent" mono>
          {kindLabel}
        </Badge>
      </div>

      <div className="grid items-center gap-2.5 sm:grid-cols-[1fr_auto_1fr]">
        <SwatchDiffPill version={vA} material={item.materialA} note={item.mappingA?.notes} />
        <span className="hidden justify-center text-accent sm:flex">
          <ArrowRight className="size-4" />
        </span>
        <SwatchDiffPill version={vB} material={item.materialB} note={item.mappingB?.notes} highlight />
      </div>
    </li>
  );
}

function SwatchDiffPill({
  version,
  material,
  note,
  highlight,
}: {
  version: number;
  material: MaterialSwatch | null;
  note?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-md border p-2",
        highlight ? "border-accent/40 bg-surface-raised" : "border-line bg-surface",
      )}
    >
      <div className="size-10 shrink-0 overflow-hidden rounded border border-line bg-swatch-surround/25">
        {material ? (
          <img
            src={material.thumbnailUrl ?? material.photoUrl}
            alt={material.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center font-mono text-[10px] text-ink-subtle">—</div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase text-ink-subtle">v{version}</span>
          {material && (
            <span className="font-mono text-[10px] text-ink-subtle">
              · {MATERIAL_FINISH_LABELS[material.finish]}
            </span>
          )}
        </div>
        <p className="truncate text-xs font-semibold text-ink">
          {material ? material.name : "Unassigned"}
        </p>
        {material && material.colorPalette.length > 0 && (
          <div className="mt-1 flex items-center gap-1">
            {material.colorPalette.slice(0, 3).map((c) => (
              <span
                key={c.hex}
                title={c.hex}
                style={{ backgroundColor: c.hex }}
                className="size-3 rounded-full border border-ink/20"
              />
            ))}
            <span className="font-mono text-[10px] text-ink-muted">{material.colorPalette[0]?.hex}</span>
          </div>
        )}
        {note && <p className="mt-0.5 truncate text-[10px] italic text-ink-muted">{note}</p>}
      </div>
    </div>
  );
}
