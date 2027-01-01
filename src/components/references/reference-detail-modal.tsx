"use client";

import { Loader2, Save, Sparkles, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useBlueprints } from "@/components/layout/blueprint-context";
import { Badge, Button, Modal, useToast } from "@/components/ui";
import { CATEGORY_META } from "@/data/categories";
import { formatBytes } from "@/lib/validators/reference";
import { PRODUCT_CATEGORIES, type PinAnnotation, type ProductCategory, type ReferenceImage } from "@/types";
import { ReferencePinCanvas } from "./reference-pin-canvas";
import { TagInput } from "./tag-input";

export interface ReferenceDetailModalProps {
  reference: ReferenceImage | null;
  onClose: () => void;
  onUpdated: (updated: ReferenceImage) => void;
  onDeleted: (deletedId: string) => void;
}

/**
 * Detail, pin-annotation, metadata edit, and delete modal for a single reference image.
 * Inner editor is keyed by reference id + updatedAt so form state resets cleanly
 * without synchronous setState inside an effect.
 */
export function ReferenceDetailModal({
  reference,
  onClose,
  onUpdated,
  onDeleted,
}: ReferenceDetailModalProps) {
  if (!reference) {
    return (
      <Modal open={false} onOpenChange={() => {}} title="Reference details" />
    );
  }

  return (
    <ReferenceDetailModalContent
      key={`${reference.id}:${reference.updatedAt}`}
      reference={reference}
      onClose={onClose}
      onUpdated={onUpdated}
      onDeleted={onDeleted}
    />
  );
}

function ReferenceDetailModalContent({
  reference,
  onClose,
  onUpdated,
  onDeleted,
}: {
  reference: ReferenceImage;
  onClose: () => void;
  onUpdated: (updated: ReferenceImage) => void;
  onDeleted: (deletedId: string) => void;
}) {
  const { blueprints } = useBlueprints();
  const { toast } = useToast();

  const [title, setTitle] = useState(reference.title);
  const [category, setCategory] = useState<ProductCategory>(reference.category);
  const [tags, setTags] = useState<string[]>(reference.tags);
  const [silhouetteNotes, setSilhouetteNotes] = useState(reference.silhouetteNotes);
  const [pins, setPins] = useState<PinAnnotation[]>(reference.pins);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoryOptions = useMemo(() => {
    const activeCategories = new Set(blueprints.map((bp) => bp.category));
    return [...PRODUCT_CATEGORIES]
      .sort((a, b) => Number(activeCategories.has(b)) - Number(activeCategories.has(a)))
      .map((id) => ({
        id,
        label: CATEGORY_META[id].label,
        hasBlueprints: activeCategories.has(id),
      }));
  }, [blueprints]);

  const isDirty = useMemo(
    () =>
      title.trim() !== reference.title ||
      category !== reference.category ||
      silhouetteNotes.trim() !== reference.silhouetteNotes ||
      JSON.stringify(tags) !== JSON.stringify(reference.tags) ||
      JSON.stringify(pins) !== JSON.stringify(reference.pins),
    [reference, title, category, silhouetteNotes, tags, pins],
  );

  const handleSave = async () => {
    if (saving) return;
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/references/${encodeURIComponent(reference.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          tags,
          silhouetteNotes: silhouetteNotes.trim(),
          pins,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        reference?: ReferenceImage;
        error?: string;
      };
      if (!response.ok || !payload.reference) {
        throw new Error(payload.error || "Could not save changes.");
      }

      onUpdated(payload.reference);
      toast({
        title: "Reference updated",
        description: `Saved changes to "${payload.reference.title}".`,
        variant: "success",
      });
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save changes.";
      setError(message);
      toast({ title: "Save failed", description: message, variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      const response = await fetch(`/api/references/${encodeURIComponent(reference.id)}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Could not delete reference.");
      }

      onDeleted(reference.id);
      toast({
        title: "Reference deleted",
        description: `Removed "${reference.title}" from your Library.`,
      });
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not delete reference.";
      setError(message);
      toast({ title: "Delete failed", description: message, variant: "error" });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !saving && !deleting) onClose();
      }}
      title={reference.title}
      description="Inspect proportions, drop optional zone detail pins, and edit metadata."
      className="w-[min(60rem,calc(100vw-2rem))]"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {!confirmDelete ? (
              <Button
                variant="ghost"
                size="sm"
                leadingIcon={<Trash2 />}
                onClick={() => setConfirmDelete(true)}
                disabled={saving || deleting}
                className="text-danger hover:bg-danger-soft hover:text-danger"
              >
                Delete
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-danger">Delete permanently?</span>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleDelete}
                  disabled={deleting}
                  leadingIcon={deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
                >
                  {deleting ? "Deleting…" : "Confirm delete"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                >
                  Keep
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose} disabled={saving || deleting}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving || deleting || !isDirty || !title.trim()}
              leadingIcon={saving ? <Loader2 className="animate-spin" /> : <Save />}
            >
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        {/* Left: Preview + zone-note pins */}
        <div className="flex flex-col gap-3">
          <ReferencePinCanvas
            imageUrl={reference.imageUrl}
            title={title || reference.title}
            category={category}
            pins={pins}
            onPinsChange={setPins}
          />

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-subtle">
            {reference.isSample && (
              <Badge variant="warning" mono>
                <Sparkles />
                Sample asset
              </Badge>
            )}
            {reference.originalFilename && (
              <span className="font-mono">{reference.originalFilename}</span>
            )}
            {reference.fileSizeBytes !== undefined && (
              <span className="font-mono">· {formatBytes(reference.fileSizeBytes)}</span>
            )}
          </div>
        </div>

        {/* Right: Metadata form */}
        <div className="flex flex-col gap-4">
          {error && (
            <p
              role="alert"
              className="rounded-[var(--radius-control)] border border-danger/35 bg-danger-soft/60 px-3 py-2 text-xs text-danger"
            >
              {error}
            </p>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Title
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Product Category
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ProductCategory)}
              className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
            >
              {categoryOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                  {opt.hasBlueprints ? "" : " (Upcoming)"}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Tags
            </span>
            <TagInput tags={tags} onChange={setTags} />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Silhouette & Construction Notes
            </span>
            <textarea
              rows={5}
              value={silhouetteNotes}
              onChange={(e) => setSilhouetteNotes(e.target.value)}
              placeholder="Describe silhouette proportions, brim slope, panel count, or seam details to preserve."
              maxLength={2000}
              className="rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </label>
        </div>
      </div>
    </Modal>
  );
}
