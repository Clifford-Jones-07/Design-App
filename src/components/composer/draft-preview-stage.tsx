/* eslint-disable @next/next/no-img-element */
"use client";

import { History, Loader2, RotateCw, Sparkles, XCircle } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card } from "@/components/ui";
import type { CompiledDesignBrief } from "@/lib/composer";
import { cn } from "@/lib/utils/cn";
import type { DesignDraft, MaterialSwatch, ProductBlueprint } from "@/types";

export interface DraftPreviewStageProps {
  blueprint: ProductBlueprint;
  brief: CompiledDesignBrief;
  materialsById: Map<string, MaterialSwatch>;
  drafts: DesignDraft[];
  activeDraftId: string | null;
  onSelectDraft: (draftId: string) => void;
  generating: boolean;
  onCancelGeneration: () => void;
}

/**
 * Center stage of `/studio`: displays either the live Composition Preview
 * (before first generation), an interactive loading/cancel state during
 * generation, or the saved generated DesignDraft (`v1`, `v2`, ...) with
 * multi-angle frame switcher and version history pills.
 */
export function DraftPreviewStage({
  blueprint,
  brief,
  materialsById,
  drafts,
  activeDraftId,
  onSelectDraft,
  generating,
  onCancelGeneration,
}: DraftPreviewStageProps) {
  const [selectedAngleId, setSelectedAngleId] = useState<string | null>(null);
  const [showComposition, setShowComposition] = useState(false);

  const activeDraft =
    drafts.find((d) => d.id === activeDraftId) ?? drafts[0] ?? null;
  const heroRef = brief.structured.references[0] ?? null;
  const assignedZones = brief.structured.zones.filter((z) => z.assignedMaterial !== null);

  const angleLabels = new Map(blueprint.defaultViewAngles.map((a) => [a.id, a.label]));
  const activeFrames = activeDraft?.turnaroundFrames ?? [];
  const activeFrame =
    activeFrames.find((f) => f.angleId === selectedAngleId) ?? activeFrames[0] ?? null;
  const activeImageUrl = activeFrame?.imageUrl ?? activeDraft?.outputImageUrl ?? null;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="size-4 text-accent" />
          <span className="text-sm font-semibold text-ink">
            {activeDraft && !showComposition ? `Generated Draft` : "Composition Preview"}
          </span>
          {activeDraft && (
            <>
              <Badge variant="accent" mono>
                v{activeDraft.version}
              </Badge>
              <Badge variant="outline" mono>
                {activeDraft.engineId}
              </Badge>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeDraft && !generating && (
            <button
              type="button"
              onClick={() => setShowComposition((v) => !v)}
              className="rounded-md border border-line-strong bg-surface-raised px-2.5 py-1 text-xs font-medium text-ink-muted hover:text-ink"
            >
              {showComposition ? `View draft v${activeDraft.version}` : "View inputs"}
            </button>
          )}
          <Badge variant={brief.compatibility.readyToGenerate ? "success" : "outline"} mono>
            {brief.compatibility.readyToGenerate
              ? "All required zones ready"
              : `${brief.compatibility.missingRequiredZones.length} required remaining`}
          </Badge>
        </div>
      </div>

      {/* Loading state with Cancel button */}
      {generating ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center gap-4 bg-swatch-surround/25 px-6 py-16 text-center"
        >
          <span className="flex size-12 items-center justify-center rounded-full bg-surface text-accent shadow-soft">
            <Loader2 className="size-6 animate-spin" />
          </span>
          <div className="max-w-sm">
            <p className="text-base font-semibold text-ink">Generating draft preview…</p>
            <p className="mt-1 text-xs text-ink-muted">
              Compiling multimodal template, rendering {brief.structured.draftSettings.angles.length} angle
              {brief.structured.draftSettings.angles.length === 1 ? "" : "s"}, and saving the next version.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<XCircle />}
            onClick={onCancelGeneration}
          >
            Cancel generation
          </Button>
        </div>
      ) : activeDraft && activeImageUrl && !showComposition ? (
        <div className="flex flex-col">
          {/* Generated draft image preview */}
          <div className="bg-swatch-surround/25 p-4">
            <div className="overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface shadow-soft">
              <img
                src={activeImageUrl}
                alt={`Draft v${activeDraft.version} preview`}
                className="block w-full object-contain"
              />
            </div>
          </div>

          {/* Multi-angle frame switcher when multiple angles were rendered */}
          {activeFrames.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-line bg-surface-sunken/40 px-4 py-2.5">
              <RotateCw className="size-3.5 shrink-0 text-ink-subtle" />
              <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">Angles:</span>
              {activeFrames.map((frame) => {
                const isSelected = (activeFrame?.angleId ?? "") === frame.angleId;
                return (
                  <button
                    key={frame.angleId}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedAngleId(frame.angleId)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors",
                      isSelected
                        ? "border-accent bg-accent text-on-accent"
                        : "border-line-strong bg-surface-raised text-ink-muted hover:text-ink",
                    )}
                  >
                    {angleLabels.get(frame.angleId) ?? frame.angleId}
                  </button>
                );
              })}
            </div>
          )}

          {/* Saved draft versions strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <History className="size-3.5 text-ink-subtle" />
              <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                Saved versions:
              </span>
              {drafts.map((d) => {
                const isCurrent = d.id === activeDraft.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={isCurrent}
                    onClick={() => {
                      onSelectDraft(d.id);
                      setSelectedAngleId(null);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium transition-colors",
                      isCurrent
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface-raised text-ink-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    v{d.version}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[11px] text-ink-subtle">
              {activeDraft.stylePreset.renderMode} · {activeDraft.stylePreset.creativeFreedom} fidelity
            </span>
          </div>
        </div>
      ) : (
        /* Live input composition preview (before first draft or when toggled) */
        <div className="grid gap-4 bg-swatch-surround/25 p-4 md:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface">
            <div className="aspect-[4/3] w-full bg-swatch-surround/25">
              {heroRef ? (
                <img
                  src={heroRef.imageUrl}
                  alt={heroRef.title}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full items-center justify-center p-4 text-center text-xs text-ink-subtle">
                  Pick a primary hero reference in the Reference Tray
                </div>
              )}
            </div>
            <div className="border-t border-line px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                Hero Silhouette
              </p>
              <p className="truncate text-xs font-semibold text-ink">
                {heroRef ? heroRef.title : "Blueprint proportions only"}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-[var(--radius-control)] border border-line bg-surface p-3.5">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                Assigned Zone Swatches ({assignedZones.length}/{blueprint.zones.length})
              </p>
              {assignedZones.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {assignedZones.map((z) => {
                    const mat = materialsById.get(z.assignedMaterial!.id);
                    return (
                      <li key={z.zoneId} className="flex items-center gap-2 text-xs">
                        <span className="size-7 shrink-0 overflow-hidden rounded border border-line bg-swatch-surround/25">
                          {mat && (
                            <img
                              src={mat.thumbnailUrl ?? mat.photoUrl}
                              alt={mat.name}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-ink">{z.label}</span>
                          <span className="block truncate text-[11px] text-ink-muted">
                            {z.assignedMaterial!.name}
                          </span>
                        </div>
                        <div className="flex shrink-0 gap-0.5">
                          {z.assignedMaterial!.dominantHexes.slice(0, 3).map((hex) => (
                            <span
                              key={hex}
                              title={hex}
                              style={{ backgroundColor: hex }}
                              className="size-3.5 rounded-full border border-ink/20"
                            />
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-ink-muted">
                  Assign material swatches on the right, then click Generate draft to render v1.
                </p>
              )}
            </div>

            <div className="border-t border-line pt-2.5 text-[11px] text-ink-subtle">
              Click <span className="font-medium text-ink">Generate draft</span> to render &amp; save your first version.
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
