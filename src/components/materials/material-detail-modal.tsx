/* eslint-disable @next/next/no-img-element */
"use client";

import { Loader2, Save, Sparkles, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, Modal, useToast } from "@/components/ui";
import {
  MATERIAL_FINISH_LABELS,
  MATERIAL_TYPE_GROUPS,
  MATERIAL_TYPE_META,
  ORDERED_QUANTITY_UNITS,
  QUANTITY_UNIT_LABELS,
} from "@/data/materials";
import { formatBytes } from "@/lib/validators/reference";
import {
  MATERIAL_FINISHES,
  MATERIAL_STOCK_STATUSES,
  MATERIAL_TYPES,
  type MaterialFinish,
  type MaterialStockStatus,
  type MaterialSwatch,
  type MaterialType,
  type PaletteColor,
  type QuantityUnit,
} from "@/types";
import { ColorPaletteEditor } from "./color-palette-editor";

export interface MaterialDetailModalProps {
  material: MaterialSwatch | null;
  onClose: () => void;
  onUpdated: (updated: MaterialSwatch) => void;
  onDeleted: (deletedId: string) => void;
}

const STOCK_LABELS: Record<MaterialStockStatus, string> = {
  "in-stock": "In stock",
  low: "Low stock",
  "out-of-stock": "Out of stock",
};

/**
 * Detail, palette-edit, inventory-edit, and delete modal for a MaterialSwatch.
 * Inner editor is keyed by id + updatedAt so state resets without effect cascades.
 */
export function MaterialDetailModal({
  material,
  onClose,
  onUpdated,
  onDeleted,
}: MaterialDetailModalProps) {
  if (!material) {
    return <Modal open={false} onOpenChange={() => {}} title="Material details" />;
  }

  return (
    <MaterialDetailModalContent
      key={`${material.id}:${material.updatedAt}`}
      material={material}
      onClose={onClose}
      onUpdated={onUpdated}
      onDeleted={onDeleted}
    />
  );
}

function MaterialDetailModalContent({
  material,
  onClose,
  onUpdated,
  onDeleted,
}: {
  material: MaterialSwatch;
  onClose: () => void;
  onUpdated: (updated: MaterialSwatch) => void;
  onDeleted: (deletedId: string) => void;
}) {
  const { toast } = useToast();

  const [name, setName] = useState(material.name);
  const [materialType, setMaterialType] = useState<MaterialType>(material.materialType);
  const [colorPalette, setColorPalette] = useState<PaletteColor[]>(material.colorPalette);
  const [finish, setFinish] = useState<MaterialFinish>(material.finish);
  const [textureNotes, setTextureNotes] = useState(material.textureNotes);
  const [quantityOnHand, setQuantityOnHand] = useState(String(material.quantityOnHand));
  const [unit, setUnit] = useState<QuantityUnit>(material.unit);
  const [stockStatus, setStockStatus] = useState<MaterialStockStatus>(material.stockStatus);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDirty = useMemo(
    () =>
      name.trim() !== material.name ||
      materialType !== material.materialType ||
      finish !== material.finish ||
      textureNotes.trim() !== material.textureNotes ||
      Number(quantityOnHand) !== material.quantityOnHand ||
      unit !== material.unit ||
      stockStatus !== material.stockStatus ||
      JSON.stringify(colorPalette) !== JSON.stringify(material.colorPalette),
    [material, name, materialType, finish, textureNotes, quantityOnHand, unit, stockStatus, colorPalette],
  );

  const handleSave = async () => {
    if (saving) return;
    if (!name.trim()) {
      setError("Material name is required.");
      return;
    }
    const parsedQty = Number(quantityOnHand);
    if (!Number.isFinite(parsedQty) || parsedQty < 0) {
      setError("Quantity on hand must be 0 or greater.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/materials/${encodeURIComponent(material.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          materialType,
          colorPalette,
          finish,
          textureNotes: textureNotes.trim(),
          quantityOnHand: parsedQty,
          unit,
          stockStatus,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        material?: MaterialSwatch;
        error?: string;
      };
      if (!response.ok || !payload.material) {
        throw new Error(payload.error || "Could not save changes.");
      }

      onUpdated(payload.material);
      toast({
        title: "Material updated",
        description: `Saved changes to "${payload.material.name}".`,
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
      const response = await fetch(`/api/materials/${encodeURIComponent(material.id)}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Could not delete material.");
      }

      onDeleted(material.id);
      toast({
        title: "Material deleted",
        description: `Removed "${material.name}" from your Materials on Hand.`,
      });
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not delete material.";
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
      title={material.name}
      description="Inspect swatch colors, update stock quantities, and edit craft notes."
      className="w-[min(58rem,calc(100vw-2rem))]"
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
              disabled={saving || deleting || !isDirty || !name.trim()}
              leadingIcon={saving ? <Loader2 className="animate-spin" /> : <Save />}
            >
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        {/* Left: Full swatch photo on neutral surround + file details */}
        <div className="flex flex-col gap-3">
          <div className="aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-control)] border border-line bg-swatch-surround/35">
            <img
              src={material.photoUrl}
              alt={name || material.name}
              className="h-full w-full object-contain"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-subtle">
            {material.isSample && (
              <Badge variant="warning" mono>
                <Sparkles />
                Sample swatch
              </Badge>
            )}
            {material.originalFilename && <span className="font-mono">{material.originalFilename}</span>}
            {material.fileSizeBytes !== undefined && (
              <span className="font-mono">· {formatBytes(material.fileSizeBytes)}</span>
            )}
          </div>

          <div className="flex flex-col gap-1.5 pt-1">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Color Palette Swatches
            </span>
            <ColorPaletteEditor colors={colorPalette} onChange={setColorPalette} />
          </div>
        </div>

        {/* Right: Structured edit form */}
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
              Material Name
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Material Type
              </span>
              <select
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value as MaterialType)}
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

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Finish
              </span>
              <select
                value={finish}
                onChange={(e) => setFinish(e.target.value as MaterialFinish)}
                className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
              >
                {MATERIAL_FINISHES.map((f) => (
                  <option key={f} value={f}>
                    {MATERIAL_FINISH_LABELS[f]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Quantity
              </span>
              <input
                type="number"
                min="0"
                step="any"
                value={quantityOnHand}
                onChange={(e) => setQuantityOnHand(e.target.value)}
                className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 font-mono text-sm text-ink focus:border-accent focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Unit
              </span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as QuantityUnit)}
                className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
              >
                {ORDERED_QUANTITY_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {QUANTITY_UNIT_LABELS[u].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Stock Status
              </span>
              <select
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value as MaterialStockStatus)}
                className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
              >
                {MATERIAL_STOCK_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STOCK_LABELS[status]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Texture & Pattern Notes
            </span>
            <textarea
              rows={4}
              value={textureNotes}
              onChange={(e) => setTextureNotes(e.target.value)}
              placeholder="Weave, weight, grain, pattern scale, drape, or care notes…"
              maxLength={2000}
              className="rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </label>
        </div>
      </div>
    </Modal>
  );
}
