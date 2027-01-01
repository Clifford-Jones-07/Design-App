import { MATERIAL_FINISH_LABELS, MATERIAL_TYPE_META } from "@/data/materials";
import type {
  CreativeFreedom,
  MaterialSwatch,
  ProductBlueprint,
  ProjectReference,
  ReferenceImage,
  RenderMode,
  StylePreset,
  ViewAngle,
  ViewAngleMode,
  ViewContext,
  ZoneMaterialMapping,
} from "@/types";
import { evaluateDesignCompatibility, type CompatibilityReport } from "./compatibility";

export const BACKDROP_PRESETS: Array<{
  id: string;
  label: string;
  context: ViewContext;
  promptPhrase: string;
}> = [
  {
    id: "warm-linen",
    label: "Warm Linen Seamless",
    context: "studio-backdrop",
    promptPhrase: "seamless warm linen craft studio backdrop with soft diffused north-window daylight",
  },
  {
    id: "neutral-gray",
    label: "Neutral 18% Gray",
    context: "studio-backdrop",
    promptPhrase: "color-calibrated neutral 18% gray cyclorama studio backdrop with balanced softbox lighting",
  },
  {
    id: "soft-ivory",
    label: "Soft Daylight Ivory",
    context: "studio-backdrop",
    promptPhrase: "clean matte ivory seamless sweep with crisp natural side-fill lighting and gentle contact shadow",
  },
  {
    id: "atelier-table",
    label: "Atelier Worktable",
    context: "lifestyle-scene",
    promptPhrase: "natural sunlit craft atelier wooden worktable setting with shallow depth of field",
  },
  {
    id: "outdoor-natural",
    label: "Outdoor Natural Light",
    context: "lifestyle-scene",
    promptPhrase: "soft overcast outdoor editorial lifestyle setting with true-to-life natural daylight",
  },
];

export const RENDER_MODE_PROMPTS: Record<RenderMode, string> = {
  photoreal:
    "Photorealistic product studio photograph showing true material weave, stitch tension, seam construction, and natural surface texture.",
  sketch:
    "Clean editorial fashion/industrial craft marker & ink illustration preserving silhouette proportions, seam lines, and swatch colorways.",
  "technical-spec":
    "Crisp technical flat / spec-sheet rendering with clear seam callouts, topstitch lines, and accurate panel proportions.",
};

export const FIDELITY_PROMPTS: Record<CreativeFreedom, { label: string; summary: string; instruction: string }> = {
  strict: {
    label: "Strict",
    summary: "Preserve exact swatch colors, grain/pattern scale, and surface texture.",
    instruction:
      "STRICT MATERIAL FIDELITY: Match every assigned swatch's exact hex colorway, texture, finish, and pattern scale without inventing extra prints, trims, or color shifts.",
  },
  subtle: {
    label: "Subtle",
    summary: "Keep materials faithful with gentle natural lighting and drape harmonization.",
    instruction:
      "SUBTLE FIDELITY: Preserve assigned swatch hues and textures faithfully while allowing subtle natural drape, fold shading, and realistic lighting blend.",
  },
  balanced: {
    label: "Balanced",
    summary: "Allow light styling polish while honoring each zone's material family and palette.",
    instruction:
      "BALANCED FIDELITY: Honor each zone's material family, dominant palette, and silhouette while permitting tasteful construction polish.",
  },
  expressive: {
    label: "Expressive",
    summary: "Treat swatches and references as strong creative inspiration with freer interpretation.",
    instruction:
      "EXPRESSIVE LATITUDE: Use the selected silhouette references and material palettes as creative direction with expressive artistic interpretation.",
  },
};

export function resolveViewAngles(blueprint: ProductBlueprint, mode: ViewAngleMode): ViewAngle[] {
  const all = blueprint.defaultViewAngles;
  if (all.length === 0) return [];
  if (mode === "single-hero") {
    return [all[0]];
  }
  if (mode === "front-side") {
    const front = all[0];
    const side =
      all.find((a) => a.azimuthDeg === 90) ??
      all.find((a) => a.azimuthDeg === 45) ??
      all[1];
    return side && side.id !== front.id ? [front, side] : [front];
  }
  return all;
}

export interface CompiledDesignBriefJson {
  schemaVersion: 1;
  projectTitle: string;
  blueprint: {
    id: string;
    name: string;
    category: string;
    version: number;
    promptHints: string[];
  };
  references: Array<{
    id: string;
    title: string;
    role: string;
    isPrimary: boolean;
    imageUrl: string;
    silhouetteNotes: string;
    pins: Array<{ note: string; zoneId?: string; x: number; y: number }>;
  }>;
  zones: Array<{
    zoneId: string;
    label: string;
    role: string;
    required: boolean;
    assignedMaterial: {
      id: string;
      name: string;
      materialType: string;
      finish: string;
      dominantHexes: string[];
      textureNotes: string;
      zoneNotes?: string;
      compatible: boolean;
    } | null;
  }>;
  draftSettings: {
    renderMode: RenderMode;
    viewContext: ViewContext;
    viewAngleMode: ViewAngleMode;
    angles: Array<{ id: string; label: string; azimuthDeg: number; elevationDeg: number }>;
    backdrop: string;
    creativeFreedom: CreativeFreedom;
  };
  makerNotes: string;
  readiness: {
    readyToGenerate: boolean;
    missingRequiredZones: string[];
    advisoryCount: number;
  };
}

export interface CompiledDesignBrief {
  structured: CompiledDesignBriefJson;
  prompt: string;
  compatibility: CompatibilityReport;
}

export interface CompileDesignBriefInput {
  projectTitle: string;
  blueprint: ProductBlueprint;
  projectReferences: ProjectReference[];
  zoneMaterials: ZoneMaterialMapping[];
  stylePreset: StylePreset;
  makerNotes: string;
  referencesById: Map<string, ReferenceImage>;
  materialsById: Map<string, MaterialSwatch>;
}

/**
 * Compiles live composer selections into both a structured JSON payload (for
 * Phase 6 DraftEngine adapters) and a human-readable prompt following
 * `docs/prompt-templates.md`.
 */
export function compileDesignBrief(input: CompileDesignBriefInput): CompiledDesignBrief {
  const {
    projectTitle,
    blueprint,
    projectReferences,
    zoneMaterials,
    stylePreset,
    makerNotes,
    referencesById,
    materialsById,
  } = input;

  const compatibility = evaluateDesignCompatibility(blueprint, zoneMaterials, materialsById);
  const mappingByZone = new Map(zoneMaterials.map((m) => [m.zoneId, m]));

  const resolvedRefs = projectReferences
    .map((pr, idx) => {
      const ref = referencesById.get(pr.referenceId);
      if (!ref) return null;
      const mergedPins = pr.pins.length > 0 ? pr.pins : ref.pins;
      return {
        id: ref.id,
        title: ref.title,
        role: pr.role,
        isPrimary: Boolean(pr.isPrimary ?? idx === 0),
        imageUrl: ref.imageUrl,
        silhouetteNotes: ref.silhouetteNotes,
        pins: mergedPins.map((p) => ({ note: p.note, zoneId: p.zoneId, x: p.x, y: p.y })),
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  // Guarantee primary reference comes first
  resolvedRefs.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));

  const resolvedZones = blueprint.zones.map((zone) => {
    const assignment = mappingByZone.get(zone.id);
    const mat = assignment ? materialsById.get(assignment.materialId) : undefined;
    if (!mat) {
      return {
        zoneId: zone.id,
        label: zone.label,
        role: zone.role,
        required: zone.required,
        assignedMaterial: null,
      };
    }
    return {
      zoneId: zone.id,
      label: zone.label,
      role: zone.role,
      required: zone.required,
      assignedMaterial: {
        id: mat.id,
        name: mat.name,
        materialType: mat.materialType,
        finish: mat.finish,
        dominantHexes: mat.colorPalette.map((c) => c.hex),
        textureNotes: mat.textureNotes,
        zoneNotes: assignment?.notes?.trim() || undefined,
        compatible: !compatibility.mismatchedZoneIds.has(zone.id),
      },
    };
  });

  const angles = resolveViewAngles(blueprint, stylePreset.viewAngleMode);
  const backdropPreset =
    BACKDROP_PRESETS.find((b) => b.id === stylePreset.backdrop) ??
    BACKDROP_PRESETS.find((b) => b.context === stylePreset.viewContext) ??
    BACKDROP_PRESETS[0];

  const structured: CompiledDesignBriefJson = {
    schemaVersion: 1,
    projectTitle: projectTitle.trim() || `Untitled ${blueprint.name}`,
    blueprint: {
      id: blueprint.id,
      name: blueprint.name,
      category: blueprint.category,
      version: blueprint.version,
      promptHints: blueprint.promptHints ?? [],
    },
    references: resolvedRefs,
    zones: resolvedZones,
    draftSettings: {
      renderMode: stylePreset.renderMode,
      viewContext: stylePreset.viewContext,
      viewAngleMode: stylePreset.viewAngleMode,
      angles: angles.map((a) => ({
        id: a.id,
        label: a.label,
        azimuthDeg: a.azimuthDeg,
        elevationDeg: a.elevationDeg,
      })),
      backdrop: backdropPreset.id,
      creativeFreedom: stylePreset.creativeFreedom,
    },
    makerNotes: makerNotes.trim(),
    readiness: {
      readyToGenerate: compatibility.readyToGenerate,
      missingRequiredZones: compatibility.missingRequiredZones.map((z) => z.id),
      advisoryCount: compatibility.advisories.length,
    },
  };

  // Build human-readable prompt following docs/prompt-templates.md
  const sections: string[] = [];

  const hints = blueprint.promptHints?.length
    ? ` (${blueprint.promptHints.join("; ")})`
    : "";
  sections.push(
    `PRODUCT: ${blueprint.name} [${blueprint.category}]${hints}.`,
  );

  if (resolvedRefs.length > 0) {
    const refLines = resolvedRefs.map((r) => {
      const tag = r.isPrimary ? "PRIMARY HERO" : "SECONDARY";
      const pinNotes = r.pins.length
        ? ` | Pins: ${r.pins.map((p) => (p.zoneId ? `[${p.zoneId}] ${p.note}` : p.note)).join("; ")}`
        : "";
      const notes = r.silhouetteNotes ? ` — ${r.silhouetteNotes}` : "";
      return `- ${tag} (${r.role}): "${r.title}"${notes}${pinNotes}`;
    });
    sections.push(`REFERENCES:\n${refLines.join("\n")}`);
  } else {
    sections.push("REFERENCES:\n- None selected (using blueprint proportions only).");
  }

  const assignedLines = resolvedZones
    .filter((z) => z.assignedMaterial !== null)
    .map((z) => {
      const m = z.assignedMaterial!;
      const hexList = m.dominantHexes.length > 0 ? ` [${m.dominantHexes.join(", ")}]` : "";
      const typeLabel = MATERIAL_TYPE_META[m.materialType as keyof typeof MATERIAL_TYPE_META]?.label ?? m.materialType;
      const finishLabel =
        MATERIAL_FINISH_LABELS[m.finish as keyof typeof MATERIAL_FINISH_LABELS] ?? m.finish;
      const extra = [m.textureNotes, m.zoneNotes].filter(Boolean).join(" · ");
      return `- ${z.label} (${z.role}): ${m.name} (${typeLabel}, ${finishLabel} finish)${hexList}${extra ? ` — ${extra}` : ""}`;
    });

  const missingLabels = compatibility.missingRequiredZones.map((z) => z.label);
  sections.push(
    `ZONE MATERIALS:\n${
      assignedLines.length > 0 ? assignedLines.join("\n") : "- No zones assigned yet."
    }${missingLabels.length > 0 ? `\n- [MISSING REQUIRED ZONES: ${missingLabels.join(", ")}]` : ""}`,
  );

  const anglePhrase =
    angles.length === 1
      ? `Single hero view: ${angles[0].label} (${angles[0].azimuthDeg}° azimuth, ${angles[0].elevationDeg}° elevation).`
      : `${stylePreset.viewAngleMode === "turnaround" ? "Multi-angle turnaround" : "Front & side views"}: ${angles.map((a) => `${a.label} (${a.azimuthDeg}°)`).join(", ")}.`;

  sections.push(
    `RENDER & STAGING:\n- Style: ${RENDER_MODE_PROMPTS[stylePreset.renderMode]}\n- Camera: ${anglePhrase}\n- Backdrop & Lighting: ${backdropPreset.promptPhrase}.\n- Fidelity: ${FIDELITY_PROMPTS[stylePreset.creativeFreedom].instruction}`,
  );

  if (makerNotes.trim()) {
    sections.push(`MAKER NOTES:\n${makerNotes.trim()}`);
  }

  return {
    structured,
    prompt: sections.join("\n\n"),
    compatibility,
  };
}
