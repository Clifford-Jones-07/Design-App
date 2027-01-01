/* eslint-disable @next/next/no-img-element */
"use client";

import { AlertCircle, Camera, ImagePlus, Loader2, Sparkles, UploadCloud, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Badge, Button, Card, useToast } from "@/components/ui";
import {
  MATERIAL_FINISH_LABELS,
  MATERIAL_TYPE_GROUPS,
  MATERIAL_TYPE_META,
  ORDERED_QUANTITY_UNITS,
  QUANTITY_UNIT_LABELS,
} from "@/data/materials";
import { analyzeMaterialImageFile } from "@/lib/utils/image-color";
import { cn } from "@/lib/utils/cn";
import { deriveDefaultStockStatus } from "@/lib/validators/material";
import {
  ACCEPTED_IMAGE_INPUT,
  formatBytes,
  MAX_REFERENCE_IMAGE_BYTES,
  titleFromFilename,
  validateImageFileMeta,
} from "@/lib/validators/reference";
import {
  MATERIAL_FINISHES,
  MATERIAL_TYPES,
  type MaterialFinish,
  type MaterialStockStatus,
  type MaterialSwatch,
  type MaterialType,
  type PaletteColor,
  type QuantityUnit,
} from "@/types";
import { ColorPaletteEditor } from "./color-palette-editor";

interface StagedMaterial {
  file: File;
  previewUrl: string;
  thumbnailBlob: Blob | null;
  name: string;
  materialType: MaterialType;
  colorPalette: PaletteColor[];
  finish: MaterialFinish;
  textureNotes: string;
  quantityOnHand: string;
  unit: QuantityUnit;
  unitTouched: boolean;
  stockStatus: MaterialStockStatus;
}

export interface MaterialUploadFormProps {
  defaultMaterialType?: MaterialType;
  onCreated: (created: MaterialSwatch) => void;
}

/**
 * Photo upload / mobile camera-friendly capture bar for Materials on Hand.
 * Immediately runs client-side dominant hex color extraction and optimized
 * thumbnail generation before letting the maker refine metadata and save.
 */
export function MaterialUploadForm({ defaultMaterialType, onCreated }: MaterialUploadFormProps) {
  const { toast } = useToast();

  const [staged, setStaged] = useState<StagedMaterial | null>(null);
  const [dragging, setDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const previewUrlRef = useRef<string | null>(null);
  useEffect(() => {
    previewUrlRef.current = staged?.previewUrl ?? null;
  }, [staged?.previewUrl]);
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const clearStaged = () => {
    if (staged?.previewUrl) URL.revokeObjectURL(staged.previewUrl);
    setStaged(null);
    setError(null);
  };

  const stageFile = async (file: File) => {
    const check = validateImageFileMeta({ name: file.name, type: file.type, size: file.size });
    if (!check.ok) {
      setError(check.error);
      return;
    }

    setError(null);
    setAnalyzing(true);
    if (staged?.previewUrl) URL.revokeObjectURL(staged.previewUrl);

    const previewUrl = URL.createObjectURL(file);
    const initialType: MaterialType = defaultMaterialType ?? "fabric";
    const defaultUnit = MATERIAL_TYPE_META[initialType].defaultUnit;

    let extractedColors: PaletteColor[] = [];
    let thumbnailBlob: Blob | null = null;
    try {
      const analysis = await analyzeMaterialImageFile(file, { maxColors: 5, thumbnailMaxEdge: 480 });
      extractedColors = analysis.colors;
      thumbnailBlob = analysis.thumbnailBlob;
    } catch {
      // If browser canvas decoding fails for an exotic image format, still allow saving with manual colors.
      extractedColors = [];
    } finally {
      setAnalyzing(false);
    }

    setStaged({
      file,
      previewUrl,
      thumbnailBlob,
      name: titleFromFilename(file.name),
      materialType: initialType,
      colorPalette: extractedColors,
      finish: "matte",
      textureNotes: "",
      quantityOnHand: "1",
      unit: defaultUnit,
      unitTouched: false,
      stockStatus: "in-stock",
    });
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const first = e.dataTransfer.files?.[0];
    if (first) void stageFile(first);
  };

  const handleReextract = async () => {
    if (!staged || analyzing) return;
    setAnalyzing(true);
    try {
      const analysis = await analyzeMaterialImageFile(staged.file, { maxColors: 5, thumbnailMaxEdge: 480 });
      setStaged((prev) =>
        prev ? { ...prev, colorPalette: analysis.colors, thumbnailBlob: analysis.thumbnailBlob } : null,
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!staged || submitting) return;
    const trimmedName = staged.name.trim();
    if (!trimmedName) {
      setError("Please enter a material name.");
      return;
    }
    const parsedQty = Number(staged.quantityOnHand);
    if (!Number.isFinite(parsedQty) || parsedQty < 0) {
      setError("Quantity on hand must be 0 or greater.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", staged.file);
      if (staged.thumbnailBlob && staged.thumbnailBlob.size > 0) {
        const ext = staged.thumbnailBlob.type === "image/webp" ? ".webp" : ".jpg";
        formData.append(
          "thumbnail",
          new File([staged.thumbnailBlob], `thumb${ext}`, { type: staged.thumbnailBlob.type || "image/jpeg" }),
        );
      }

      formData.append(
        "metadata",
        JSON.stringify({
          name: trimmedName,
          materialType: staged.materialType,
          colorPalette: staged.colorPalette,
          finish: staged.finish,
          textureNotes: staged.textureNotes.trim(),
          quantityOnHand: parsedQty,
          unit: staged.unit,
          stockStatus: staged.stockStatus,
        }),
      );

      const response = await fetch("/api/materials", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        material?: MaterialSwatch;
        error?: string;
      };
      if (!response.ok || !payload.material) {
        throw new Error(payload.error || "Could not save material swatch.");
      }

      clearStaged();
      onCreated(payload.material);
      toast({
        title: `Saved "${payload.material.name}"`,
        description: `${payload.material.colorPalette.length} color swatch${payload.material.colorPalette.length === 1 ? "" : "es"} recorded.`,
        variant: "success",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save material swatch.";
      setError(message);
      toast({ title: "Save failed", description: message, variant: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Compact upload / camera capture bar */}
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
            {analyzing ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">
              {analyzing
                ? "Extracting dominant colors & preview thumbnail…"
                : "Photograph or drop a material swatch"}
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">
              Dominant hex colors extract automatically · JPEG, PNG, WebP, AVIF, or GIF up to{" "}
              {formatBytes(MAX_REFERENCE_IMAGE_BYTES)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            leadingIcon={<ImagePlus />}
            onClick={() => fileInputRef.current?.click()}
            disabled={analyzing || submitting}
          >
            Choose photo
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<Camera />}
            onClick={() => cameraInputRef.current?.click()}
            disabled={analyzing || submitting}
          >
            Take photo
          </Button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_IMAGE_INPUT}
          aria-label="Upload material photo"
          className="sr-only"
          onChange={(e) => {
            const first = e.target.files?.[0];
            if (first) void stageFile(first);
            e.target.value = "";
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          aria-label="Capture material photo with camera"
          className="sr-only"
          onChange={(e) => {
            const first = e.target.files?.[0];
            if (first) void stageFile(first);
            e.target.value = "";
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[var(--radius-control)] border border-danger/35 bg-danger-soft/60 px-3.5 py-2.5 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Staged Material capture form */}
      {staged && (
        <Card className="overflow-hidden border-accent/40">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-sunken/50 px-5 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-ink">New material swatch</h3>
              <Badge variant="accent" mono>
                <Sparkles />
                {staged.colorPalette.length} colors extracted
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" leadingIcon={<X />} onClick={clearStaged} disabled={submitting}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSave}
                disabled={submitting || !staged.name.trim()}
                leadingIcon={submitting ? <Loader2 className="animate-spin" /> : <UploadCloud />}
              >
                {submitting ? "Saving…" : "Save material"}
              </Button>
            </div>
          </div>

          <div className="grid gap-5 p-5 lg:grid-cols-[15rem_1fr]">
            {/* Neutral-surround photo preview */}
            <div className="flex flex-col gap-2">
              <div className="aspect-[4/3] overflow-hidden rounded-[var(--radius-control)] border border-line bg-swatch-surround/30">
                <img
                  src={staged.previewUrl}
                  alt={staged.name || staged.file.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-ink-subtle">
                <span className="truncate" title={staged.file.name}>
                  {staged.file.name}
                </span>
                <span className="shrink-0">{formatBytes(staged.file.size)}</span>
              </div>
              {staged.thumbnailBlob && (
                <p className="font-mono text-[10px] text-ink-subtle">
                  Optimized thumbnail ready ({formatBytes(staged.thumbnailBlob.size)})
                </p>
              )}
            </div>

            {/* Structured craft fields */}
            <div className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    Material Name
                  </span>
                  <input
                    type="text"
                    value={staged.name}
                    onChange={(e) => setStaged((p) => (p ? { ...p, name: e.target.value } : null))}
                    placeholder="e.g. 12 oz Washed Olive Duck Canvas"
                    maxLength={120}
                    className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    Material Type
                  </span>
                  <select
                    value={staged.materialType}
                    onChange={(e) => {
                      const nextType = e.target.value as MaterialType;
                      setStaged((p) =>
                        p
                          ? {
                              ...p,
                              materialType: nextType,
                              unit: p.unitTouched ? p.unit : MATERIAL_TYPE_META[nextType].defaultUnit,
                            }
                          : null,
                      );
                    }}
                    className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    {MATERIAL_TYPE_GROUPS.map((group) => (
                      <optgroup key={group} label={group}>
                        {MATERIAL_TYPES.filter((id) => MATERIAL_TYPE_META[id].group === group).map((id) => (
                          <option key={id} value={id}>
                            {MATERIAL_TYPE_META[id].label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    Finish
                  </span>
                  <select
                    value={staged.finish}
                    onChange={(e) =>
                      setStaged((p) => (p ? { ...p, finish: e.target.value as MaterialFinish } : null))
                    }
                    className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    {MATERIAL_FINISHES.map((f) => (
                      <option key={f} value={f}>
                        {MATERIAL_FINISH_LABELS[f]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    Quantity on Hand
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={staged.quantityOnHand}
                    onChange={(e) => {
                      const val = e.target.value;
                      const num = Number(val);
                      setStaged((p) =>
                        p
                          ? {
                              ...p,
                              quantityOnHand: val,
                              stockStatus: Number.isFinite(num) ? deriveDefaultStockStatus(num) : p.stockStatus,
                            }
                          : null,
                      );
                    }}
                    className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 font-mono text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    Unit
                  </span>
                  <select
                    value={staged.unit}
                    onChange={(e) =>
                      setStaged((p) =>
                        p ? { ...p, unit: e.target.value as QuantityUnit, unitTouched: true } : null,
                      )
                    }
                    className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    {ORDERED_QUANTITY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {QUANTITY_UNIT_LABELS[u].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Extracted Color Swatches (editable)
                </span>
                <ColorPaletteEditor
                  colors={staged.colorPalette}
                  onChange={(colorPalette) => setStaged((p) => (p ? { ...p, colorPalette } : null))}
                  onReextract={handleReextract}
                  reextracting={analyzing}
                />
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Texture & Pattern Notes
                </span>
                <textarea
                  rows={2}
                  value={staged.textureNotes}
                  onChange={(e) => setStaged((p) => (p ? { ...p, textureNotes: e.target.value } : null))}
                  placeholder="Weave, weight (oz/gsm), grain direction, pattern scale, stretch, nap, or care notes…"
                  maxLength={2000}
                  className="rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </label>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
