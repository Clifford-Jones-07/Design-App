import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getBlueprint } from "@/blueprints/registry";
import { SAMPLE_REFERENCES } from "@/data/sample-references";
import {
  compileDraftPrompt,
  executeDraftEngine,
  MockDraftEngine,
  PROMPT_TEMPLATE_VERSION,
} from "@/lib/ai";
import { createSqliteStorageAdapter } from "@/lib/storage/sqlite-adapter";
import { DEFAULT_STYLE_PRESET, type DesignProject, type MaterialSwatch } from "@/types";

const tempDirs: string[] = [];

function makeTempDir() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "mtd-draft-engine-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeSwatch(overrides: Partial<MaterialSwatch> & Pick<MaterialSwatch, "id" | "name" | "materialType">): MaterialSwatch {
  return {
    colorPalette: [{ hex: "#A8552F", name: "Terracotta", weight: 1 }],
    finish: "matte",
    textureNotes: "Medium weight weave",
    quantityOnHand: 2,
    unit: "yd",
    stockStatus: "in-stock",
    photoUrl: `/sample-assets/materials/${overrides.id}.svg`,
    createdAt: "2026-12-31T18:00:00.000Z",
    updatedAt: "2026-12-31T18:00:00.000Z",
    ...overrides,
  };
}

describe("prompt-compiler.ts & MockDraftEngine", () => {
  const bucketHat = getBlueprint("bucket-hat");

  const materials: MaterialSwatch[] = [
    makeSwatch({
      id: "mat-crown",
      name: "Terracotta Duck Canvas",
      materialType: "canvas",
      colorPalette: [
        { hex: "#B05B35", name: "Terracotta", weight: 0.7 },
        { hex: "#8E4424", name: "Rust", weight: 0.3 },
      ],
      textureNotes: "12 oz crisp cotton duck",
    }),
    makeSwatch({
      id: "mat-side",
      name: "Raw Indigo Selvedge Denim",
      materialType: "denim",
      finish: "raw",
      colorPalette: [{ hex: "#2E4057", name: "Indigo", weight: 1 }],
      textureNotes: "3x1 right-hand twill",
    }),
    makeSwatch({
      id: "mat-brim",
      name: "Forest Waxed Canvas",
      materialType: "canvas",
      colorPalette: [{ hex: "#4F6B46", name: "Forest", weight: 1 }],
      textureNotes: "Dry waxed finish",
    }),
    makeSwatch({
      id: "mat-lining",
      name: "Natural Cream Cotton Lawn",
      materialType: "lining",
      finish: "satin",
      colorPalette: [{ hex: "#EFE6D7", name: "Cream", weight: 1 }],
      textureNotes: "Breathable lightweight weave",
    }),
    makeSwatch({
      id: "mat-interfacing",
      name: "Medium Fusible Woven Interfacing",
      materialType: "interfacing",
      colorPalette: [{ hex: "#F5F2EB", name: "Ivory", weight: 1 }],
      textureNotes: "Crisp brim stabilizer",
    }),
    makeSwatch({
      id: "mat-topstitch",
      name: "Ochre Heavy Topstitch Thread",
      materialType: "thread",
      finish: "satin",
      colorPalette: [{ hex: "#D4A240", name: "Ochre", weight: 1 }],
      unit: "spool",
      textureNotes: "Tex 60 bonded polyester",
    }),
  ];

  const project: DesignProject = {
    id: "proj-bucket-1",
    ownerId: "local-studio",
    title: "Six-Zone Field Bucket",
    blueprintId: "bucket-hat",
    references: [
      { referenceId: SAMPLE_REFERENCES[0].id, role: "silhouette", isPrimary: true, pins: [] },
      { referenceId: SAMPLE_REFERENCES[1].id, role: "detail", isPrimary: false, pins: [] },
    ],
    zoneMaterials: [
      { zoneId: "crown", materialId: "mat-crown", notes: "Bias-cut top oval" },
      { zoneId: "side-panel", materialId: "mat-side" },
      { zoneId: "brim", materialId: "mat-brim", notes: "6 concentric stitch rows" },
      { zoneId: "lining", materialId: "mat-lining" },
      { zoneId: "interfacing", materialId: "mat-interfacing" },
      { zoneId: "topstitching", materialId: "mat-topstitch" },
    ],
    stylePreset: {
      ...DEFAULT_STYLE_PRESET,
      renderMode: "photoreal",
      viewAngleMode: "front-side",
      creativeFreedom: "strict",
      backdrop: "warm-linen",
    },
    notes: "Contrast ochre topstitching around brim edge, relaxed unstructured crown.",
    createdAt: "2026-12-31T18:00:00.000Z",
    updatedAt: "2026-12-31T18:00:00.000Z",
  };

  it("injects all 6 Bucket Hat zones, hex swatches, references, and negative constraints accurately", () => {
    const compiled = compileDraftPrompt({
      project,
      blueprint: bucketHat,
      references: SAMPLE_REFERENCES,
      materials,
    });

    expect(compiled.templateVersion).toBe(PROMPT_TEMPLATE_VERSION);
    expect(compiled.zoneSpecs).toHaveLength(6);
    expect(compiled.angles).toHaveLength(2);

    // Every Bucket Hat zone label and ID is present
    for (const zone of bucketHat.zones) {
      expect(compiled.prompt).toContain(zone.label);
      expect(compiled.prompt).toContain(`[${zone.id} · ${zone.role}]`);
    }

    // Every assigned swatch hex code is injected accurately
    for (const expectedHex of ["#B05B35", "#8E4424", "#2E4057", "#4F6B46", "#EFE6D7", "#F5F2EB", "#D4A240"]) {
      expect(compiled.prompt).toContain(expectedHex);
    }

    // Multimodal attachments contain 2 references + 6 unique swatches
    const refAttachments = compiled.attachments.filter((a) => a.kind === "reference");
    const matAttachments = compiled.attachments.filter((a) => a.kind === "material");
    expect(refAttachments).toHaveLength(2);
    expect(refAttachments[0].slot).toBe("REF-1");
    expect(refAttachments[0].isPrimary).toBe(true);
    expect(matAttachments).toHaveLength(6);

    // Maker notes & strict negative constraints are included
    expect(compiled.prompt).toContain("Contrast ochre topstitching around brim edge");
    expect(compiled.prompt).toContain("NEGATIVE CONSTRAINTS:");
    expect(compiled.negativeConstraints.some((c) => c.includes("assigned blueprint zone boundaries"))).toBe(true);
    expect(compiled.negativeConstraints.some((c) => c.includes("hex colors"))).toBe(true);
  });

  it("generates deterministic mock SVGs and increments persisted draft versions (v1 -> v2)", async () => {
    const compiled = compileDraftPrompt({
      project,
      blueprint: bucketHat,
      references: SAMPLE_REFERENCES,
      materials,
    });

    const engine = new MockDraftEngine();
    const result = await executeDraftEngine(engine, compiled, { timeoutMs: 5000, maxRetries: 0 });
    expect(result.engineId).toBe("mock-composite");
    expect(result.turnaroundFrames).toHaveLength(2);

    const svgText = new TextDecoder().decode(result.hero.bytes);
    expect(svgText).toContain("<svg");
    expect(svgText).toContain("#B05B35");
    expect(svgText).toContain("#2E4057");
    expect(svgText).toContain("Six-Zone Field Bucket");

    const dir = makeTempDir();
    const store = createSqliteStorageAdapter({
      dbPath: path.join(dir, "studio.sqlite"),
      uploadsDir: path.join(dir, "uploads"),
    });

    const v1 = await store.createDraft({
      projectId: project.id,
      selectedReferenceIds: project.references.map((r) => r.referenceId),
      zoneMaterials: project.zoneMaterials,
      stylePreset: project.stylePreset,
      compiledPrompt: compiled.prompt,
      engineId: result.engineId,
      notes: project.notes,
      hero: result.hero,
      turnaroundFrames: result.turnaroundFrames,
    });
    expect(v1.version).toBe(1);
    expect(v1.outputImageUrl).toMatch(/^\/api\/drafts\/file\/.+\.svg$/);
    expect(v1.turnaroundFrames).toHaveLength(2);

    const filename = v1.outputImageUrl!.split("/").pop()!;
    const served = await store.readDraftFile(filename);
    expect(served?.mimeType).toBe("image/svg+xml");

    const v2 = await store.createDraft({
      projectId: project.id,
      selectedReferenceIds: project.references.map((r) => r.referenceId),
      zoneMaterials: project.zoneMaterials,
      stylePreset: project.stylePreset,
      compiledPrompt: compiled.prompt,
      engineId: result.engineId,
      notes: "Second iteration",
      hero: result.hero,
      turnaroundFrames: result.turnaroundFrames,
    });
    expect(v2.version).toBe(2);

    const listed = await store.listDrafts(project.id);
    expect(listed.map((d) => d.version)).toEqual([2, 1]);

    expect(await store.deleteDraft(v1.id)).toBe(true);
    expect(await store.readDraftFile(filename)).toBeNull();
    store.close();
  });
});
