import { MATERIAL_FINISH_LABELS, MATERIAL_TYPE_META } from "@/data/materials";
import {
  BACKDROP_PRESETS,
  compileDesignBrief,
  FIDELITY_PROMPTS,
  RENDER_MODE_PROMPTS,
  resolveViewAngles,
  type CompiledDesignBrief,
} from "@/lib/composer";
import type {
  DesignProject,
  MaterialSwatch,
  ProductBlueprint,
  ReferenceImage,
  ReferenceRole,
  StylePreset,
  ViewAngle,
} from "@/types";

export const PROMPT_TEMPLATE_VERSION = "1.0.0" as const;

const REFERENCE_ROLE_GUIDANCE: Record<ReferenceRole, string> = {
  silhouette: "Follow overall silhouette, proportion ratio, and outer profile",
  structure: "Follow panel construction, seam placement, and structural stiffness",
  detail: "Adopt specific stitching, edge treatment, or hardware details noted",
  mood: "Borrow visual atmosphere and styling finish only",
};

export interface MultimodalImageAttachment {
  /** Stable slot tag referenced in the prompt text (e.g. "REF-1", "SWATCH-1"). */
  slot: string;
  kind: "reference" | "material";
  id: string;
  label: string;
  url: string;
  role?: ReferenceRole;
  isPrimary?: boolean;
  zoneIds?: string[];
  hexPalette?: string[];
}

export interface CompiledZoneSpec {
  zoneId: string;
  label: string;
  role: string;
  required: boolean;
  materialId: string;
  materialName: string;
  materialType: string;
  materialTypeLabel: string;
  finish: string;
  finishLabel: string;
  hexPalette: string[];
  textureNotes: string;
  zoneNotes?: string;
  attachmentSlot: string;
  compatible: boolean;
}

export interface CompiledDraftRequest {
  templateVersion: typeof PROMPT_TEMPLATE_VERSION;
  projectId: string;
  projectTitle: string;
  blueprint: {
    id: string;
    name: string;
    category: string;
    version: number;
    promptHints: string[];
  };
  /** Final multimodal text prompt ready to send to any DraftEngine provider. */
  prompt: string;
  /** Explicit negative constraints passed separately and appended to `prompt`. */
  negativeConstraints: string[];
  /** Ordered reference + material photo attachments mapped to prompt slot tags. */
  attachments: MultimodalImageAttachment[];
  /** Per-zone material assignments in blueprint order. */
  zoneSpecs: CompiledZoneSpec[];
  /** Camera angles to render based on blueprint defaults + stylePreset.viewAngleMode. */
  angles: ViewAngle[];
  stylePreset: StylePreset;
  backdropLabel: string;
  makerNotes: string;
  /** Underlying Phase 5 structured brief + compatibility report. */
  brief: CompiledDesignBrief;
}

export interface CompileDraftPromptInput {
  project: DesignProject;
  blueprint: ProductBlueprint;
  references: ReferenceImage[];
  materials: MaterialSwatch[];
}

export function buildNegativeConstraints(stylePreset: StylePreset): string[] {
  const constraints = [
    "Do not invent unprovided prints, patterns, logos, text, or watermarks.",
    "Do not ignore or bleed across assigned blueprint zone boundaries.",
    "Do not substitute unrequested hardware, trims, or materials outside the assigned swatches.",
    "Do not distort the primary reference silhouette proportions unless explicitly requested in maker notes.",
  ];

  if (stylePreset.creativeFreedom === "strict" || stylePreset.creativeFreedom === "subtle") {
    constraints.push(
      "Do not shift assigned swatch hex colors, weave/grain scale, or surface finish away from the attached material photos.",
    );
  }

  return constraints;
}

/**
 * Compiles a DesignProject + ProductBlueprint + library images into a versioned
 * multimodal request payload consumed by all DraftEngine adapters.
 */
export function compileDraftPrompt(input: CompileDraftPromptInput): CompiledDraftRequest {
  const { project, blueprint, references, materials } = input;
  const referencesById = new Map(references.map((r) => [r.id, r]));
  const materialsById = new Map(materials.map((m) => [m.id, m]));

  const brief = compileDesignBrief({
    projectTitle: project.title,
    blueprint,
    projectReferences: project.references,
    zoneMaterials: project.zoneMaterials,
    stylePreset: project.stylePreset,
    makerNotes: project.notes,
    referencesById,
    materialsById,
  });

  const attachments: MultimodalImageAttachment[] = [];

  // 1. Reference image attachments (primary hero first)
  const refSlotById = new Map<string, string>();
  brief.structured.references.forEach((ref, idx) => {
    const slot = `REF-${idx + 1}`;
    refSlotById.set(ref.id, slot);
    attachments.push({
      slot,
      kind: "reference",
      id: ref.id,
      label: ref.title,
      url: ref.imageUrl,
      role: ref.role as ReferenceRole,
      isPrimary: ref.isPrimary,
    });
  });

  // 2. Deduplicated material swatch attachments with zone mapping
  const materialSlotById = new Map<string, string>();
  const materialZonesById = new Map<string, string[]>();
  for (const zone of brief.structured.zones) {
    if (!zone.assignedMaterial) continue;
    const matId = zone.assignedMaterial.id;
    const existing = materialZonesById.get(matId) ?? [];
    existing.push(zone.zoneId);
    materialZonesById.set(matId, existing);
  }

  let swatchCounter = 0;
  for (const [matId, zoneIds] of materialZonesById.entries()) {
    const mat = materialsById.get(matId);
    if (!mat) continue;
    swatchCounter += 1;
    const slot = `SWATCH-${swatchCounter}`;
    materialSlotById.set(matId, slot);
    attachments.push({
      slot,
      kind: "material",
      id: mat.id,
      label: mat.name,
      url: mat.photoUrl,
      zoneIds,
      hexPalette: mat.colorPalette.map((c) => c.hex),
    });
  }

  // 3. Per-zone material specs in blueprint order
  const zoneSpecs: CompiledZoneSpec[] = brief.structured.zones
    .filter((z) => z.assignedMaterial !== null)
    .map((z) => {
      const m = z.assignedMaterial!;
      const typeMeta = MATERIAL_TYPE_META[m.materialType as keyof typeof MATERIAL_TYPE_META];
      const finishLabel =
        MATERIAL_FINISH_LABELS[m.finish as keyof typeof MATERIAL_FINISH_LABELS] ?? m.finish;
      return {
        zoneId: z.zoneId,
        label: z.label,
        role: z.role,
        required: z.required,
        materialId: m.id,
        materialName: m.name,
        materialType: m.materialType,
        materialTypeLabel: typeMeta?.label ?? m.materialType,
        finish: m.finish,
        finishLabel,
        hexPalette: m.dominantHexes,
        textureNotes: m.textureNotes,
        zoneNotes: m.zoneNotes,
        attachmentSlot: materialSlotById.get(m.id) ?? "SWATCH",
        compatible: m.compatible,
      };
    });

  const angles = resolveViewAngles(blueprint, project.stylePreset.viewAngleMode);
  const backdropPreset =
    BACKDROP_PRESETS.find((b) => b.id === project.stylePreset.backdrop) ??
    BACKDROP_PRESETS.find((b) => b.context === project.stylePreset.viewContext) ??
    BACKDROP_PRESETS[0];

  const negativeConstraints = buildNegativeConstraints(project.stylePreset);

  // 4. Assemble versioned multimodal prompt text (docs/prompt-templates.md v1.0.0)
  const sections: string[] = [];

  sections.push(
    `[TEMPLATE v${PROMPT_TEMPLATE_VERSION}]\nPRODUCT: ${blueprint.name} (${blueprint.category})${
      blueprint.promptHints?.length ? ` — ${blueprint.promptHints.join("; ")}` : ""
    }.`,
  );

  if (brief.structured.references.length > 0) {
    const lines = brief.structured.references.map((ref) => {
      const slot = refSlotById.get(ref.id) ?? "REF";
      const tier = ref.isPrimary ? "PRIMARY HERO" : "SECONDARY";
      const roleCue = REFERENCE_ROLE_GUIDANCE[ref.role as ReferenceRole] ?? ref.role;
      const pinNotes = ref.pins.length
        ? ` | Pins: ${ref.pins.map((p) => (p.zoneId ? `[${p.zoneId}] ${p.note}` : p.note)).join("; ")}`
        : "";
      const notes = ref.silhouetteNotes ? ` — ${ref.silhouetteNotes}` : "";
      return `- [${slot}] ${tier} (${ref.role}: ${roleCue}): "${ref.title}"${notes}${pinNotes}`;
    });
    sections.push(`REFERENCES:\n${lines.join("\n")}`);
  } else {
    sections.push("REFERENCES:\n- None attached; derive clean silhouette strictly from blueprint proportions.");
  }

  if (zoneSpecs.length > 0) {
    const lines = zoneSpecs.map((z) => {
      const hexStr = z.hexPalette.length > 0 ? ` | Hex: ${z.hexPalette.join(", ")}` : "";
      const details = [z.textureNotes, z.zoneNotes].filter(Boolean).join(" · ");
      return `- ${z.label} [${z.zoneId} · ${z.role}] -> [${z.attachmentSlot}] ${z.materialName} (${z.materialTypeLabel}, ${z.finishLabel} finish)${hexStr}${
        details ? ` — ${details}` : ""
      }`;
    });
    sections.push(`ZONE MATERIALS:\n${lines.join("\n")}`);
  } else {
    sections.push("ZONE MATERIALS:\n- No zones assigned.");
  }

  const angleSummary =
    angles.length === 1
      ? `Single hero angle: ${angles[0].label} (${angles[0].azimuthDeg}° azimuth, ${angles[0].elevationDeg}° elevation).`
      : `${project.stylePreset.viewAngleMode === "turnaround" ? "Turnaround sequence" : "Front & side views"}: ${angles
          .map((a) => `${a.label} (${a.azimuthDeg}°/${a.elevationDeg}°)`)
          .join(", ")}.`;

  sections.push(
    `RENDER & STAGING:\n- Style: ${RENDER_MODE_PROMPTS[project.stylePreset.renderMode]}\n- Camera: ${angleSummary}\n- Backdrop & Lighting: ${backdropPreset.promptPhrase}.\n- Material Fidelity: ${FIDELITY_PROMPTS[project.stylePreset.creativeFreedom].instruction}`,
  );

  if (project.notes.trim()) {
    sections.push(`MAKER NOTES:\n${project.notes.trim()}`);
  }

  sections.push(`NEGATIVE CONSTRAINTS:\n${negativeConstraints.map((c) => `- ${c}`).join("\n")}`);

  return {
    templateVersion: PROMPT_TEMPLATE_VERSION,
    projectId: project.id,
    projectTitle: project.title.trim() || `Untitled ${blueprint.name}`,
    blueprint: {
      id: blueprint.id,
      name: blueprint.name,
      category: blueprint.category,
      version: blueprint.version,
      promptHints: blueprint.promptHints ?? [],
    },
    prompt: sections.join("\n\n"),
    negativeConstraints,
    attachments,
    zoneSpecs,
    angles,
    stylePreset: project.stylePreset,
    backdropLabel: backdropPreset.label,
    makerNotes: project.notes.trim(),
    brief,
  };
}
