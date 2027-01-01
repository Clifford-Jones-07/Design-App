/* eslint-disable @next/next/no-img-element */
"use client";

import { AlertCircle, Camera, ImagePlus, Loader2, Trash2, UploadCloud } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useBlueprints } from "@/components/layout/blueprint-context";
import { Badge, Button, Card, useToast } from "@/components/ui";
import { CATEGORY_META } from "@/data/categories";
import {
  ACCEPTED_IMAGE_INPUT,
  formatBytes,
  MAX_BATCH_UPLOAD_COUNT,
  MAX_REFERENCE_IMAGE_BYTES,
  titleFromFilename,
  validateImageFileMeta,
} from "@/lib/validators/reference";
import { cn } from "@/lib/utils/cn";
import { PRODUCT_CATEGORIES, type ProductCategory, type ReferenceImage } from "@/types";
import { TagInput } from "./tag-input";

interface StagedReference {
  localId: string;
  file: File;
  previewUrl: string;
  title: string;
  category: ProductCategory;
  tags: string[];
  silhouetteNotes: string;
}

export interface ReferenceUploadZoneProps {
  defaultCategory?: ProductCategory;
  onUploaded: (created: ReferenceImage[]) => void;
}

/**
 * Drag-and-drop + browse + camera upload zone supporting multiple reference
 * images with per-file metadata editing before saving.
 */
export function ReferenceUploadZone({ defaultCategory, onUploaded }: ReferenceUploadZoneProps) {
  const { blueprints, active } = useBlueprints();
  const { toast } = useToast();

  const fallbackCategory: ProductCategory = defaultCategory ?? active?.category ?? PRODUCT_CATEGORIES[0];

  const [staged, setStaged] = useState<StagedReference[]>([]);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Order categories with registered blueprints first, then remaining catalog categories.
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

  // Revoke object URLs on unmount to avoid leaking memory.
  const stagedRef = useRef(staged);
  useEffect(() => {
    stagedRef.current = staged;
  }, [staged]);
  useEffect(() => {
    return () => {
      stagedRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const addFiles = (incoming: File[]) => {
    if (incoming.length === 0) return;

    const nextErrors: string[] = [];
    const accepted: StagedReference[] = [];
    const remainingSlots = Math.max(0, MAX_BATCH_UPLOAD_COUNT - staged.length);

    if (incoming.length > remainingSlots) {
      nextErrors.push(
        `You can stage up to ${MAX_BATCH_UPLOAD_COUNT} images per upload batch (${remainingSlots} slot${remainingSlots === 1 ? "" : "s"} left).`,
      );
    }

    for (const file of incoming.slice(0, remainingSlots)) {
      const check = validateImageFileMeta({ name: file.name, type: file.type, size: file.size });
      if (!check.ok) {
        nextErrors.push(check.error);
        continue;
      }
      const localId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      accepted.push({
        localId,
        file,
        previewUrl: URL.createObjectURL(file),
        title: titleFromFilename(file.name),
        category: fallbackCategory,
        tags: [],
        silhouetteNotes: "",
      });
    }

    setErrors(nextErrors);
    if (accepted.length > 0) {
      setStaged((prev) => [...prev, ...accepted]);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    addFiles(Array.from(e.dataTransfer.files));
  };

  const updateStaged = (localId: string, patch: Partial<Omit<StagedReference, "localId" | "file" | "previewUrl">>) => {
    setStaged((prev) => prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)));
  };

  const removeStaged = (localId: string) => {
    setStaged((prev) => {
      const target = prev.find((i) => i.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.localId !== localId);
    });
  };

  const clearAll = () => {
    staged.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setStaged([]);
    setErrors([]);
  };

  const handleUpload = async () => {
    if (staged.length === 0 || submitting) return;

    const missingTitle = staged.find((s) => !s.title.trim());
    if (missingTitle) {
      setErrors(["Every reference needs a title before saving."]);
      return;
    }

    setSubmitting(true);
    setErrors([]);

    try {
      const formData = new FormData();
      const metadata = staged.map((item) => ({
        title: item.title.trim(),
        category: item.category,
        tags: item.tags,
        silhouetteNotes: item.silhouetteNotes.trim(),
        pins: [],
      }));

      for (const item of staged) {
        formData.append("files", item.file);
      }
      formData.append("metadata", JSON.stringify(metadata));

      const response = await fetch("/api/references", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        references?: ReferenceImage[];
        error?: string;
      };

      if (!response.ok || !payload.references) {
        throw new Error(payload.error || "Upload failed. Please check your files and try again.");
      }

      clearAll();
      onUploaded(payload.references);
      toast({
        title:
          payload.references.length === 1
            ? `Saved "${payload.references[0].title}"`
            : `Saved ${payload.references.length} references`,
        description: "Added to your Reference Library.",
        variant: "success",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not upload reference images.";
      setErrors([message]);
      toast({ title: "Upload failed", description: message, variant: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Dropzone bar */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDragging(false);
          }
        }}
        onDrop={handleDrop}
        className={cn(
          "flex flex-col gap-4 rounded-[var(--radius-card)] border-2 border-dashed px-5 py-5 transition-colors sm:flex-row sm:items-center sm:justify-between",
          dragging
            ? "border-accent bg-accent-soft/35"
            : "border-line-strong bg-surface/80 hover:border-accent/60",
        )}
      >
        <div className="flex items-start gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-accent">
            <UploadCloud className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">
              Drop reference images here, or pick files to stage
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">
              JPEG, PNG, WebP, AVIF, or GIF · up to {formatBytes(MAX_REFERENCE_IMAGE_BYTES)} each · multiple images supported
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            leadingIcon={<ImagePlus />}
            onClick={() => fileInputRef.current?.click()}
            disabled={submitting}
          >
            Choose images
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<Camera />}
            onClick={() => cameraInputRef.current?.click()}
            disabled={submitting}
          >
            Camera
          </Button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_IMAGE_INPUT}
          multiple
          aria-label="Upload reference images"
          className="sr-only"
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          aria-label="Capture reference photo with camera"
          className="sr-only"
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </div>

      {/* Validation errors */}
      {errors.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-danger/35 bg-danger-soft/60 px-3.5 py-2.5 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <ul className="space-y-1">
            {errors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Staged metadata cards */}
      {staged.length > 0 && (
        <Card className="overflow-hidden border-accent/40">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-sunken/50 px-5 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-ink">
                Ready to save ({staged.length})
              </h3>
              <Badge variant="accent" mono>
                {staged.length === 1 ? "1 image" : `${staged.length} images`}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={clearAll} disabled={submitting}>
                Clear all
              </Button>
              <Button
                size="sm"
                onClick={handleUpload}
                disabled={submitting}
                leadingIcon={submitting ? <Loader2 className="animate-spin" /> : <UploadCloud />}
              >
                {submitting
                  ? "Saving…"
                  : staged.length === 1
                    ? "Save reference"
                    : `Save ${staged.length} references`}
              </Button>
            </div>
          </div>

          <div className="divide-y divide-line">
            {staged.map((item) => (
              <div key={item.localId} className="grid gap-4 p-5 md:grid-cols-[12rem_1fr]">
                {/* Thumbnail */}
                <div className="flex flex-col gap-2">
                  <div className="aspect-[4/3] overflow-hidden rounded-[var(--radius-control)] border border-line bg-swatch-surround/25">
                    <img
                      src={item.previewUrl}
                      alt={item.title || item.file.name}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[11px] text-ink-subtle">
                    <span className="truncate font-mono" title={item.file.name}>
                      {item.file.name}
                    </span>
                    <span className="shrink-0 font-mono">{formatBytes(item.file.size)}</span>
                  </div>
                </div>

                {/* Per-reference metadata form */}
                <div className="flex flex-col gap-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                        Title
                      </span>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => updateStaged(item.localId, { title: e.target.value })}
                        placeholder="e.g. Wide-brim linen bucket"
                        maxLength={120}
                        className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                        Product Category
                      </span>
                      <select
                        value={item.category}
                        onChange={(e) =>
                          updateStaged(item.localId, { category: e.target.value as ProductCategory })
                        }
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
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Tags
                    </span>
                    <TagInput
                      tags={item.tags}
                      onChange={(tags) => updateStaged(item.localId, { tags })}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                        Silhouette & Construction Notes
                      </span>
                      <button
                        type="button"
                        onClick={() => removeStaged(item.localId)}
                        disabled={submitting}
                        className="inline-flex items-center gap-1 text-xs text-ink-subtle hover:text-danger"
                      >
                        <Trash2 className="size-3.5" />
                        Remove
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={item.silhouetteNotes}
                      onChange={(e) => updateStaged(item.localId, { silhouetteNotes: e.target.value })}
                      placeholder="What should the draft take from this reference? (brim angle, seam lines, proportions…)"
                      maxLength={2000}
                      className="rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
