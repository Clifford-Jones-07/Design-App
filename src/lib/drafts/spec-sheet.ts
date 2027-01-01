import { CATEGORY_META } from "@/data/categories";
import { formatQuantity, MATERIAL_FINISH_LABELS, MATERIAL_TYPE_META } from "@/data/materials";
import type {
  DesignDraft,
  DesignProject,
  DraftCurationStatus,
  MaterialSwatch,
  ProductBlueprint,
  ReferenceImage,
} from "@/types";

export const CURATION_STATUS_LABELS: Record<DraftCurationStatus, string> = {
  draft: "Draft",
  shortlisted: "Shortlisted",
  finalized: "Finalized",
  built: "Built",
};

export interface MakerSpecSheetInput {
  draft: DesignDraft;
  project: DesignProject | null;
  blueprint: ProductBlueprint | null;
  references: ReferenceImage[];
  materialsById: Map<string, MaterialSwatch>;
  /** Optional absolute origin (e.g. window.location.origin) so exported HTML resolves images cleanly. */
  origin?: string;
}

export interface MakerSpecSheetZoneRow {
  zoneId: string;
  zoneLabel: string;
  role: string;
  required: boolean;
  materialName: string;
  materialType: string;
  finish: string;
  hexPalette: string[];
  quantityOnHand: string;
  stockStatus: string;
  textureNotes: string;
  zoneNotes: string;
}

export interface MakerSpecSheetData {
  exportedAt: string;
  projectTitle: string;
  draftVersion: string;
  curationStatus: string;
  blueprintName: string;
  categoryLabel: string;
  engineId: string;
  createdAt: string;
  outputImageUrl: string | null;
  stylePreset: DesignDraft["stylePreset"];
  references: Array<{
    id: string;
    title: string;
    imageUrl: string;
    silhouetteNotes: string;
  }>;
  zones: MakerSpecSheetZoneRow[];
  makerNotes: string;
}

function resolveUrl(url: string | null | undefined, origin?: string): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith("data:")) return url;
  if (origin) return `${origin.replace(/\/$/, "")}${url.startsWith("/") ? url : `/${url}`}`;
  return url;
}

export function buildMakerSpecSheetData(input: MakerSpecSheetInput): MakerSpecSheetData {
  const { draft, project, blueprint, references, materialsById, origin } = input;
  const mappingByZone = new Map(draft.zoneMaterials.map((m) => [m.zoneId, m]));

  const orderedZones = blueprint
    ? blueprint.zones
    : draft.zoneMaterials.map((m) => ({
        id: m.zoneId,
        label: m.zoneId,
        role: "outer" as const,
        required: false,
        compatibleMaterialTypes: [],
        notes: "",
      }));

  const zones: MakerSpecSheetZoneRow[] = orderedZones.map((zone) => {
    const mapping = mappingByZone.get(zone.id);
    const mat = mapping ? materialsById.get(mapping.materialId) : undefined;
    if (!mat) {
      return {
        zoneId: zone.id,
        zoneLabel: zone.label,
        role: zone.role,
        required: zone.required,
        materialName: "Unassigned",
        materialType: "—",
        finish: "—",
        hexPalette: [],
        quantityOnHand: "—",
        stockStatus: "—",
        textureNotes: "",
        zoneNotes: mapping?.notes ?? "",
      };
    }
    return {
      zoneId: zone.id,
      zoneLabel: zone.label,
      role: zone.role,
      required: zone.required,
      materialName: mat.name,
      materialType: MATERIAL_TYPE_META[mat.materialType]?.label ?? mat.materialType,
      finish: MATERIAL_FINISH_LABELS[mat.finish] ?? mat.finish,
      hexPalette: mat.colorPalette.map((c) => c.hex),
      quantityOnHand: formatQuantity(mat.quantityOnHand, mat.unit),
      stockStatus: mat.stockStatus,
      textureNotes: mat.textureNotes,
      zoneNotes: mapping?.notes ?? "",
    };
  });

  const categoryLabel = blueprint
    ? CATEGORY_META[blueprint.category]?.label ?? blueprint.category
    : "Product";

  return {
    exportedAt: new Date().toISOString(),
    projectTitle: project?.title ?? `Project ${draft.projectId.slice(0, 8)}`,
    draftVersion: `v${draft.version}`,
    curationStatus: CURATION_STATUS_LABELS[draft.curationStatus] ?? draft.curationStatus,
    blueprintName: blueprint?.name ?? "Custom Blueprint",
    categoryLabel,
    engineId: draft.engineId,
    createdAt: draft.createdAt,
    outputImageUrl: resolveUrl(draft.outputImageUrl, origin),
    stylePreset: draft.stylePreset,
    references: references.map((ref) => ({
      id: ref.id,
      title: ref.title,
      imageUrl: resolveUrl(ref.imageUrl, origin) ?? ref.imageUrl,
      silhouetteNotes: ref.silhouetteNotes,
    })),
    zones,
    makerNotes: draft.notes,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Generates a clean, self-contained, print-friendly HTML Maker Spec Sheet
 * suitable for downloading or printing/saving to PDF.
 */
export function buildMakerSpecSheetHtml(input: MakerSpecSheetInput): string {
  const data = buildMakerSpecSheetData(input);
  const createdDate = new Date(data.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const rowsHtml = data.zones
    .map((row) => {
      const swatches =
        row.hexPalette.length > 0
          ? row.hexPalette
              .map(
                (hex) =>
                  `<span class="swatch"><span class="dot" style="background:${escapeHtml(hex)}"></span>${escapeHtml(hex)}</span>`,
              )
              .join("")
          : `<span class="muted">—</span>`;
      const notes = [row.textureNotes, row.zoneNotes].filter(Boolean).join(" · ");
      return `<tr>
        <td><strong>${escapeHtml(row.zoneLabel)}</strong><div class="sub">${escapeHtml(row.role)}${row.required ? " · Required" : ""}</div></td>
        <td><strong>${escapeHtml(row.materialName)}</strong><div class="sub">${escapeHtml(row.materialType)}</div></td>
        <td>${escapeHtml(row.finish)}</td>
        <td><div class="swatches">${swatches}</div></td>
        <td class="mono">${escapeHtml(row.quantityOnHand)}</td>
        <td>${notes ? escapeHtml(notes) : `<span class="muted">—</span>`}</td>
      </tr>`;
    })
    .join("\n");

  const refsHtml =
    data.references.length > 0
      ? data.references
          .map(
            (ref) => `<figure class="ref-card">
          <img src="${escapeHtml(ref.imageUrl)}" alt="${escapeHtml(ref.title)}" />
          <figcaption><strong>${escapeHtml(ref.title)}</strong>${ref.silhouetteNotes ? `<p>${escapeHtml(ref.silhouetteNotes)}</p>` : ""}</figcaption>
        </figure>`,
          )
          .join("\n")
      : `<p class="muted">No reference images attached (blueprint proportions only).</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(data.projectTitle)} · ${escapeHtml(data.draftVersion)} Maker Spec Sheet</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px;
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      color: #2b2420;
      background: #fbf7f0;
      line-height: 1.45;
    }
    .sheet { max-width: 960px; margin: 0 auto; background: #ffffff; border: 1px solid #e0d4bf; border-radius: 12px; padding: 32px; }
    header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #e0d4bf; padding-bottom: 16px; margin-bottom: 24px; }
    .eyebrow { font-family: ui-monospace, Consolas, monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #a8552f; margin: 0 0 4px; }
    h1 { font-family: Georgia, serif; font-size: 26px; margin: 0; }
    h2 { font-family: Georgia, serif; font-size: 17px; margin: 24px 0 10px; border-bottom: 1px solid #ece3d3; padding-bottom: 6px; }
    .meta { text-align: right; font-family: ui-monospace, Consolas, monospace; font-size: 12px; color: #65584c; }
    .pill { display: inline-block; border: 1px solid #c4b08f; background: #f4ede1; border-radius: 999px; padding: 2px 10px; font-size: 11px; font-weight: 600; margin-left: 6px; }
    .visuals { display: grid; grid-template-columns: 1.35fr 1fr; gap: 20px; align-items: start; }
    .draft-frame { border: 1px solid #e0d4bf; border-radius: 10px; background: #e8e4dc; padding: 12px; }
    .draft-frame img { display: block; width: 100%; height: auto; border-radius: 6px; }
    .refs { display: grid; gap: 12px; }
    .ref-card { margin: 0; border: 1px solid #e0d4bf; border-radius: 10px; overflow: hidden; background: #fbf7f0; }
    .ref-card img { display: block; width: 100%; max-height: 170px; object-fit: contain; background: #e8e4dc; }
    .ref-card figcaption { padding: 8px 10px; font-size: 12px; }
    .ref-card p { margin: 4px 0 0; color: #65584c; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #e0d4bf; vertical-align: top; }
    th { font-family: ui-monospace, Consolas, monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #65584c; background: #f4ede1; }
    .sub { font-size: 11px; color: #65584c; margin-top: 2px; text-transform: capitalize; }
    .swatches { display: flex; flex-wrap: wrap; gap: 4px; }
    .swatch { display: inline-flex; align-items: center; gap: 4px; font-family: ui-monospace, Consolas, monospace; font-size: 11px; border: 1px solid #e0d4bf; border-radius: 999px; padding: 1px 6px; background: #fbf7f0; }
    .dot { width: 10px; height: 10px; border-radius: 999px; border: 1px solid rgba(0,0,0,0.2); display: inline-block; }
    .mono { font-family: ui-monospace, Consolas, monospace; white-space: nowrap; }
    .muted { color: #8c7e6f; }
    .notes-box { border: 1px solid #e0d4bf; background: #fbf7f0; border-radius: 8px; padding: 12px 14px; font-size: 13px; white-space: pre-wrap; }
    footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #e0d4bf; display: flex; justify-content: space-between; font-family: ui-monospace, Consolas, monospace; font-size: 11px; color: #8c7e6f; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border: none; border-radius: 0; padding: 0; max-width: none; }
      tr { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <article class="sheet">
    <header>
      <div>
        <p class="eyebrow">Material-to-Draft Studio · Maker Spec Sheet</p>
        <h1>${escapeHtml(data.projectTitle)} <span class="pill">${escapeHtml(data.draftVersion)}</span><span class="pill">${escapeHtml(data.curationStatus)}</span></h1>
      </div>
      <div class="meta">
        <div>${escapeHtml(data.blueprintName)} · ${escapeHtml(data.categoryLabel)}</div>
        <div>Created ${escapeHtml(createdDate)}</div>
        <div>${escapeHtml(data.stylePreset.renderMode)} · ${escapeHtml(data.stylePreset.creativeFreedom)} fidelity</div>
      </div>
    </header>

    <section class="visuals">
      <div>
        <h2>Draft Preview</h2>
        <div class="draft-frame">
          ${data.outputImageUrl ? `<img src="${escapeHtml(data.outputImageUrl)}" alt="Draft ${escapeHtml(data.draftVersion)}" />` : `<p class="muted">No draft image recorded.</p>`}
        </div>
      </div>
      <div>
        <h2>Input References (${data.references.length})</h2>
        <div class="refs">${refsHtml}</div>
      </div>
    </section>

    <section>
      <h2>Zone Bill of Materials</h2>
      <table>
        <thead>
          <tr>
            <th>Zone</th>
            <th>Material</th>
            <th>Finish</th>
            <th>Color Palette</th>
            <th>Qty on Hand</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </section>

    <section>
      <h2>Maker Notes</h2>
      <div class="notes-box">${data.makerNotes ? escapeHtml(data.makerNotes) : "No maker notes recorded."}</div>
    </section>

    <footer>
      <span>Engine: ${escapeHtml(data.engineId)}</span>
      <span>Backdrop: ${escapeHtml(data.stylePreset.backdrop ?? "warm-linen")} · View: ${escapeHtml(data.stylePreset.viewAngleMode)}</span>
    </footer>
  </article>
</body>
</html>`;
}

export function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "draft"
  );
}
