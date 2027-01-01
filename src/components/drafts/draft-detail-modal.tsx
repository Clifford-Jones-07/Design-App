/* eslint-disable @next/next/no-img-element */
"use client";

import {
  ChevronDown,
  ChevronUp,
  CopyPlus,
  FileSpreadsheet,
  Images,
  Layers,
  Loader2,
  RotateCw,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { Badge, Button, ButtonLink, Modal, useToast } from "@/components/ui";
import { formatQuantity, MATERIAL_FINISH_LABELS, MATERIAL_TYPE_META } from "@/data/materials";
import { CURATION_STATUS_LABELS } from "@/lib/drafts";
import { cn } from "@/lib/utils/cn";
import {
  DRAFT_CURATION_STATUSES,
  type DesignDraft,
  type DesignProject,
  type DraftCurationStatus,
  type MaterialSwatch,
  type ProductBlueprint,
  type ReferenceImage,
} from "@/types";

export interface DraftDetailModalProps {
  draft: DesignDraft | null;
  project: DesignProject | null;
  blueprint: ProductBlueprint | null;
  referencesById: Map<string, ReferenceImage>;
  materialsById: Map<string, MaterialSwatch>;
  onClose: () => void;
  onStatusChange: (draftId: string, nextStatus: DraftCurationStatus) => Promise<void>;
  onDeleted: (draftId: string) => void;
  onOpenSpecSheet: (draft: DesignDraft) => void;
}

/**
 * Draft Detail & Audit View: pins the generated draft directly beside the exact
 * input Reference Image(s) and Zone Material Swatches used to create it.
 */
export function DraftDetailModal({
  draft,
  project,
  blueprint,
  referencesById,
  materialsById,
  onClose,
  onStatusChange,
  onDeleted,
  onOpenSpecSheet,
}: DraftDetailModalProps) {
  if (!draft) {
    return <Modal open={false} onOpenChange={() => {}} title="Draft details" />;
  }

  return (
    <DraftDetailModalContent
      key={draft.id}
      draft={draft}
      project={project}
      blueprint={blueprint}
      referencesById={referencesById}
      materialsById={materialsById}
      onClose={onClose}
      onStatusChange={onStatusChange}
      onDeleted={onDeleted}
      onOpenSpecSheet={onOpenSpecSheet}
    />
  );
}

function DraftDetailModalContent({
  draft,
  project,
  blueprint,
  referencesById,
  materialsById,
  onClose,
  onStatusChange,
  onDeleted,
  onOpenSpecSheet,
}: {
  draft: DesignDraft;
  project: DesignProject | null;
  blueprint: ProductBlueprint | null;
  referencesById: Map<string, ReferenceImage>;
  materialsById: Map<string, MaterialSwatch>;
  onClose: () => void;
  onStatusChange: (draftId: string, nextStatus: DraftCurationStatus) => Promise<void>;
  onDeleted: (draftId: string) => void;
  onOpenSpecSheet: (draft: DesignDraft) => void;
}) {
  const { toast } = useToast();
  const [selectedAngleId, setSelectedAngleId] = useState<string | null>(
    draft.turnaroundFrames[0]?.angleId ?? null,
  );
  const [promptOpen, setPromptOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const angleLabels = new Map((blueprint?.defaultViewAngles ?? []).map((a) => [a.id, a.label]));
  const activeFrame =
    draft.turnaroundFrames.find((f) => f.angleId === selectedAngleId) ??
    draft.turnaroundFrames[0] ??
    null;
  const displayUrl = activeFrame?.imageUrl ?? draft.outputImageUrl;

  const usedRefs = draft.selectedReferenceIds
    .map((id) => referencesById.get(id))
    .filter((r): r is ReferenceImage => Boolean(r));

  const zoneLabels = new Map((blueprint?.zones ?? []).map((z) => [z.id, z]));

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/drafts/${encodeURIComponent(draft.id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Could not delete draft.");
      }
      onDeleted(draft.id);
      toast({ title: `Deleted draft v${draft.version}`, description: project?.title });
      onClose();
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete draft.",
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !deleting) onClose();
      }}
      title={`${project?.title ?? "Project"} · v${draft.version}`}
      description="Audit the generated output alongside the exact input references and material swatches."
      className="w-[min(66rem,calc(100vw-2rem))]"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {!confirmDelete ? (
              <Button
                variant="ghost"
                size="sm"
                leadingIcon={<Trash2 />}
                onClick={() => setConfirmDelete(true)}
                disabled={deleting}
                className="text-danger hover:bg-danger-soft hover:text-danger"
              >
                Delete
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-danger">Delete v{draft.version}?</span>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleDelete}
                  disabled={deleting}
                  leadingIcon={deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
                >
                  {deleting ? "Deleting…" : "Confirm"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                  Keep
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={<FileSpreadsheet />}
              onClick={() => {
                onClose();
                onOpenSpecSheet(draft);
              }}
            >
              Maker Spec Sheet
            </Button>
            <ButtonLink
              href={`/studio?fromDraft=${encodeURIComponent(draft.id)}`}
              size="sm"
              leadingIcon={<CopyPlus />}
            >
              Duplicate &amp; Tweak in Studio
            </ButtonLink>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        {/* Left: Pinned Generated Draft Output */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="accent" mono>
                v{draft.version}
              </Badge>
              <Badge variant="outline" mono>
                {draft.engineId}
              </Badge>
              <Badge variant="neutral">
                {draft.stylePreset.renderMode} · {draft.stylePreset.creativeFreedom}
              </Badge>
            </div>

            <label className="flex items-center gap-1.5 text-xs">
              <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">Status</span>
              <select
                aria-label="Draft curation status"
                value={draft.curationStatus}
                disabled={updatingStatus}
                onChange={async (e) => {
                  setUpdatingStatus(true);
                  try {
                    await onStatusChange(draft.id, e.target.value as DraftCurationStatus);
                  } finally {
                    setUpdatingStatus(false);
                  }
                }}
                className="h-8 rounded-md border border-line-strong bg-surface-raised px-2 text-xs font-medium text-ink focus:border-accent focus:outline-none"
              >
                {DRAFT_CURATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {CURATION_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="overflow-hidden rounded-[var(--radius-control)] border border-line bg-swatch-surround/25 p-3">
            {displayUrl ? (
              <img
                src={displayUrl}
                alt={`Draft v${draft.version}`}
                className="block w-full rounded-md bg-surface object-contain"
              />
            ) : (
              <div className="flex aspect-[4/3] items-center justify-center text-xs text-ink-subtle">
                No output image saved
              </div>
            )}
          </div>

          {draft.turnaroundFrames.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <RotateCw className="size-3.5 text-ink-subtle" />
              {draft.turnaroundFrames.map((frame) => {
                const active = activeFrame?.angleId === frame.angleId;
                return (
                  <button
                    key={frame.angleId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedAngleId(frame.angleId)}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors",
                      active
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

          {draft.notes && (
            <div className="rounded-[var(--radius-control)] border border-line bg-surface-sunken/50 p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Maker Notes</p>
              <p className="mt-1 text-xs leading-relaxed text-ink">{draft.notes}</p>
            </div>
          )}

          {/* Collapsible compiled prompt audit */}
          <div className="rounded-[var(--radius-control)] border border-line bg-surface-raised">
            <button
              type="button"
              onClick={() => setPromptOpen((v) => !v)}
              aria-expanded={promptOpen}
              className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <span className="font-mono uppercase tracking-wider">Compiled Prompt Snapshot</span>
              {promptOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
            {promptOpen && (
              <pre className="max-h-56 overflow-auto border-t border-line bg-surface-sunken/60 p-3 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap text-ink">
                {draft.compiledPrompt}
              </pre>
            )}
          </div>
        </div>

        {/* Right: Exact Input References & Zone Material Swatches */}
        <div className="flex flex-col gap-5">
          {/* Input References */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <Images className="size-4 text-accent" />
              <h3 className="text-sm font-semibold text-ink">
                Input Reference Images ({usedRefs.length})
              </h3>
            </div>
            {usedRefs.length > 0 ? (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {usedRefs.map((ref, idx) => (
                  <div
                    key={ref.id}
                    className="overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface-raised"
                  >
                    <div className="aspect-[4/3] w-full border-b border-line bg-swatch-surround/25">
                      <img src={ref.imageUrl} alt={ref.title} className="h-full w-full object-contain" />
                    </div>
                    <div className="p-2.5">
                      <div className="flex items-center justify-between gap-1">
                        <p className="truncate text-xs font-semibold text-ink">{ref.title}</p>
                        {idx === 0 && (
                          <Badge variant="accent" mono className="text-[10px]">
                            Hero
                          </Badge>
                        )}
                      </div>
                      {ref.silhouetteNotes && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-ink-muted">{ref.silhouetteNotes}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-[var(--radius-control)] border border-dashed border-line p-3 text-xs text-ink-subtle">
                Generated from blueprint proportions without attached reference images.
              </p>
            )}
          </section>

          {/* Assigned Zone Material Swatches */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <Layers className="size-4 text-accent" />
              <h3 className="text-sm font-semibold text-ink">
                Zone Material Swatches ({draft.zoneMaterials.length})
              </h3>
            </div>
            <ul className="space-y-2">
              {draft.zoneMaterials.map((mapping) => {
                const zone = zoneLabels.get(mapping.zoneId);
                const mat = materialsById.get(mapping.materialId);
                return (
                  <li
                    key={mapping.zoneId}
                    className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-line bg-surface-raised p-2.5"
                  >
                    <div className="size-12 shrink-0 overflow-hidden rounded-md border border-line bg-swatch-surround/30">
                      {mat && (
                        <img
                          src={mat.thumbnailUrl ?? mat.photoUrl}
                          alt={mat.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                          {zone?.label ?? mapping.zoneId}
                        </span>
                        {mat && (
                          <span className="font-mono text-[10px] text-ink-subtle">
                            {formatQuantity(mat.quantityOnHand, mat.unit)}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs font-semibold text-ink">
                        {mat ? mat.name : `Removed swatch (${mapping.materialId.slice(0, 8)})`}
                      </p>
                      {mat && (
                        <>
                          <p className="text-[11px] text-ink-muted">
                            {MATERIAL_TYPE_META[mat.materialType]?.label ?? mat.materialType} ·{" "}
                            {MATERIAL_FINISH_LABELS[mat.finish] ?? mat.finish}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {mat.colorPalette.slice(0, 4).map((c) => (
                              <span
                                key={c.hex}
                                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-sunken/60 px-1.5 py-0.5 font-mono text-[10px] text-ink-muted"
                              >
                                <span
                                  className="size-2 rounded-full border border-ink/20"
                                  style={{ backgroundColor: c.hex }}
                                />
                                {c.hex}
                              </span>
                            ))}
                          </div>
                        </>
                      )}
                      {mapping.notes && (
                        <p className="mt-1 text-[11px] italic text-ink-muted">Note: {mapping.notes}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </Modal>
  );
}
