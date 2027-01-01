/* eslint-disable @next/next/no-img-element */
"use client";

import { Download, FileCode2, Printer } from "lucide-react";
import { useMemo } from "react";
import { Badge, Button, Modal, useToast } from "@/components/ui";
import {
  buildMakerSpecSheetData,
  buildMakerSpecSheetHtml,
  slugifyFilename,
} from "@/lib/drafts";
import type {
  DesignDraft,
  DesignProject,
  MaterialSwatch,
  ProductBlueprint,
  ReferenceImage,
} from "@/types";

export interface SpecSheetModalProps {
  draft: DesignDraft | null;
  project: DesignProject | null;
  blueprint: ProductBlueprint | null;
  referencesById: Map<string, ReferenceImage>;
  materialsById: Map<string, MaterialSwatch>;
  onClose: () => void;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Clean Maker Spec Sheet Preview & Export Modal:
 * lists reference image(s), zone-by-zone material names, color hex codes,
 * quantities on hand, finish tags, and maker notes; supports print/PDF,
 * downloadable standalone HTML, and structured JSON export.
 */
export function SpecSheetModal({
  draft,
  project,
  blueprint,
  referencesById,
  materialsById,
  onClose,
}: SpecSheetModalProps) {
  const { toast } = useToast();

  const usedReferences = useMemo(() => {
    if (!draft) return [];
    return draft.selectedReferenceIds
      .map((id) => referencesById.get(id))
      .filter((r): r is ReferenceImage => Boolean(r));
  }, [draft, referencesById]);

  const data = useMemo(() => {
    if (!draft) return null;
    return buildMakerSpecSheetData({
      draft,
      project,
      blueprint,
      references: usedReferences,
      materialsById,
    });
  }, [draft, project, blueprint, usedReferences, materialsById]);

  if (!draft || !data) {
    return <Modal open={false} onOpenChange={() => {}} title="Maker Spec Sheet" />;
  }

  const baseName = `${slugifyFilename(data.projectTitle)}-${data.draftVersion}-spec-sheet`;

  const handleDownloadHtml = () => {
    const html = buildMakerSpecSheetHtml({
      draft,
      project,
      blueprint,
      references: usedReferences,
      materialsById,
      origin: window.location.origin,
    });
    triggerDownload(html, `${baseName}.html`, "text/html;charset=utf-8");
    toast({
      title: "Spec Sheet HTML downloaded",
      description: `Saved ${baseName}.html (ready to open or print to PDF).`,
      variant: "success",
    });
  };

  const handleDownloadJson = () => {
    triggerDownload(JSON.stringify(data, null, 2), `${baseName}.json`, "application/json;charset=utf-8");
    toast({
      title: "Spec Sheet JSON downloaded",
      description: `Saved ${baseName}.json.`,
      variant: "success",
    });
  };

  const handlePrint = () => {
    const html = buildMakerSpecSheetHtml({
      draft,
      project,
      blueprint,
      references: usedReferences,
      materialsById,
      origin: window.location.origin,
    });
    const printWin = window.open("", "_blank", "noopener,noreferrer");
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
      printWin.focus();
      printWin.setTimeout(() => printWin.print(), 250);
    } else {
      window.print();
    }
  };

  const createdDate = new Date(data.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Maker Spec Sheet"
      description="Print-friendly craft summary listing references, zone materials, hex swatches, finishes, and quantities."
      className="w-[min(64rem,calc(100vw-2rem))]"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" leadingIcon={<FileCode2 />} onClick={handleDownloadJson}>
              Export JSON
            </Button>
            <Button variant="secondary" size="sm" leadingIcon={<Download />} onClick={handleDownloadHtml}>
              Download HTML
            </Button>
            <Button size="sm" leadingIcon={<Printer />} onClick={handlePrint}>
              Print / Save PDF
            </Button>
          </div>
        </div>
      }
    >
      {/* Print-styled preview surface */}
      <article
        data-testid="maker-spec-sheet"
        className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-5 text-ink sm:p-6"
      >
        {/* Sheet header */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
              Material-to-Draft Studio · Maker Spec Sheet
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h3 className="text-2xl font-semibold text-ink">{data.projectTitle}</h3>
              <Badge variant="accent" mono>
                {data.draftVersion}
              </Badge>
              <Badge variant="outline">{data.curationStatus}</Badge>
            </div>
          </div>
          <div className="text-left font-mono text-xs text-ink-muted sm:text-right">
            <p>
              {data.blueprintName} · {data.categoryLabel}
            </p>
            <p>Created {createdDate}</p>
            <p>
              {data.stylePreset.renderMode} · {data.stylePreset.creativeFreedom} fidelity
            </p>
          </div>
        </header>

        {/* Visuals: Draft output + Input References */}
        <div className="mt-5 grid gap-4 md:grid-cols-[1.35fr_1fr]">
          <div>
            <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
              Draft Output
            </p>
            <div className="overflow-hidden rounded-[var(--radius-control)] border border-line bg-swatch-surround/25 p-2.5">
              {data.outputImageUrl ? (
                <img
                  src={data.outputImageUrl}
                  alt={`${data.projectTitle} ${data.draftVersion}`}
                  className="block w-full rounded bg-surface object-contain"
                />
              ) : (
                <p className="py-10 text-center text-xs text-ink-subtle">No draft preview image.</p>
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
              Input References ({data.references.length})
            </p>
            {data.references.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {data.references.map((ref) => (
                  <div
                    key={ref.id}
                    className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-line bg-surface p-2"
                  >
                    <div className="size-16 shrink-0 overflow-hidden rounded border border-line bg-swatch-surround/25">
                      <img src={ref.imageUrl} alt={ref.title} className="h-full w-full object-contain" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink">{ref.title}</p>
                      {ref.silhouetteNotes && (
                        <p className="mt-0.5 line-clamp-3 text-[11px] text-ink-muted">{ref.silhouetteNotes}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-[var(--radius-control)] border border-dashed border-line p-4 text-xs text-ink-subtle">
                Blueprint proportions only (no reference image attached).
              </p>
            )}
          </div>
        </div>

        {/* Zone-by-zone Bill of Materials table */}
        <div className="mt-6">
          <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
            Zone-by-Zone Material Spec
          </p>
          <div className="overflow-x-auto rounded-[var(--radius-control)] border border-line">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-sunken/70 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  <th className="px-3 py-2.5">Zone</th>
                  <th className="px-3 py-2.5">Material</th>
                  <th className="px-3 py-2.5">Finish</th>
                  <th className="px-3 py-2.5">Color Hexes</th>
                  <th className="px-3 py-2.5">Qty on Hand</th>
                  <th className="px-3 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.zones.map((row) => {
                  const combinedNotes = [row.textureNotes, row.zoneNotes].filter(Boolean).join(" · ");
                  return (
                    <tr key={row.zoneId} className="align-top">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-ink">{row.zoneLabel}</p>
                        <p className="text-[10px] capitalize text-ink-subtle">
                          {row.role}
                          {row.required ? " · req" : ""}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-ink">{row.materialName}</p>
                        <p className="text-[10px] text-ink-muted">{row.materialType}</p>
                      </td>
                      <td className="px-3 py-2.5 text-ink-muted">{row.finish}</td>
                      <td className="px-3 py-2.5">
                        {row.hexPalette.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {row.hexPalette.map((hex) => (
                              <span
                                key={hex}
                                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink"
                              >
                                <span
                                  className="size-2.5 rounded-full border border-ink/20"
                                  style={{ backgroundColor: hex }}
                                />
                                {hex}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-ink-subtle">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono whitespace-nowrap text-ink">
                        {row.quantityOnHand}
                      </td>
                      <td className="max-w-xs px-3 py-2.5 text-ink-muted">
                        {combinedNotes || <span className="text-ink-subtle">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Maker Notes */}
        <div className="mt-5">
          <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
            Maker Notes
          </p>
          <div className="rounded-[var(--radius-control)] border border-line bg-surface p-3 text-xs leading-relaxed text-ink">
            {data.makerNotes || <span className="italic text-ink-subtle">No maker notes recorded.</span>}
          </div>
        </div>
      </article>
    </Modal>
  );
}
