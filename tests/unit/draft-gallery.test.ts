import { describe, expect, it } from "vitest";
import { getBlueprint } from "@/blueprints/registry";
import { SAMPLE_MATERIALS } from "@/data/materials";
import { SAMPLE_REFERENCES } from "@/data/sample-references";
import { buildMakerSpecSheetData, buildMakerSpecSheetHtml, compareDraftVersions } from "@/lib/drafts";
import { DEFAULT_STYLE_PRESET, type DesignDraft, type DesignProject } from "@/types";

describe("draft comparison diff & maker spec sheet", () => {
  const bucketHat = getBlueprint("bucket-hat");
  const canvas = SAMPLE_MATERIALS.find((m) => m.materialType === "canvas")!;
  const denim = SAMPLE_MATERIALS.find((m) => m.materialType === "denim")!;
  const materialsById = new Map(SAMPLE_MATERIALS.map((m) => [m.id, m]));
  const referencesById = new Map(SAMPLE_REFERENCES.map((r) => [r.id, r]));

  const project: DesignProject = {
    id: "proj-1",
    ownerId: "local-studio",
    title: "Field Bucket Prototype",
    blueprintId: "bucket-hat",
    references: [{ referenceId: SAMPLE_REFERENCES[0].id, role: "silhouette", isPrimary: true, pins: [] }],
    zoneMaterials: [],
    stylePreset: DEFAULT_STYLE_PRESET,
    notes: "Contrast topstitching around brim edge.",
    createdAt: "2026-12-31T18:00:00.000Z",
    updatedAt: "2026-12-31T18:00:00.000Z",
  };

  const draftV1: DesignDraft = {
    id: "draft-v1",
    projectId: "proj-1",
    version: 1,
    selectedReferenceIds: [SAMPLE_REFERENCES[0].id],
    zoneMaterials: [
      { zoneId: "crown", materialId: canvas.id },
      { zoneId: "side-panel", materialId: denim.id },
      { zoneId: "brim", materialId: denim.id },
    ],
    stylePreset: DEFAULT_STYLE_PRESET,
    compiledPrompt: "prompt v1",
    outputImageUrl: "/api/drafts/file/v1.svg",
    turnaroundFrames: [{ angleId: "front", imageUrl: "/api/drafts/file/v1.svg" }],
    engineId: "mock-composite",
    status: "complete",
    curationStatus: "draft",
    notes: "Contrast topstitching around brim edge.",
    createdAt: "2026-12-31T18:00:00.000Z",
  };

  const draftV2: DesignDraft = {
    ...draftV1,
    id: "draft-v2",
    version: 2,
    zoneMaterials: [
      { zoneId: "crown", materialId: canvas.id },
      { zoneId: "side-panel", materialId: denim.id },
      { zoneId: "brim", materialId: canvas.id }, // only Brim swapped!
    ],
    curationStatus: "shortlisted",
  };

  it("flags only the swapped Brim zone when comparing v1 and v2", () => {
    const diff = compareDraftVersions(draftV1, draftV2, bucketHat, materialsById, referencesById);
    expect(diff.changedZones.map((z) => z.zone.id)).toEqual(["brim"]);
    expect(diff.changedZones[0].kind).toBe("swapped");
    expect(diff.changedZones[0].materialA?.id).toBe(denim.id);
    expect(diff.changedZones[0].materialB?.id).toBe(canvas.id);
    expect(diff.changedStyles).toHaveLength(0);
    expect(diff.references.changed).toBe(false);
    expect(diff.notesChanged).toBe(false);
    expect(diff.totalChanges).toBe(1);
  });

  it("builds structured Maker Spec Sheet data and printable HTML with zones, hexes, qty, finish, and notes", () => {
    const data = buildMakerSpecSheetData({
      draft: draftV2,
      project,
      blueprint: bucketHat,
      references: [SAMPLE_REFERENCES[0]],
      materialsById,
    });
    expect(data.draftVersion).toBe("v2");
    expect(data.curationStatus).toBe("Shortlisted");
    const brimRow = data.zones.find((z) => z.zoneId === "brim")!;
    expect(brimRow.materialName).toBe(canvas.name);
    expect(brimRow.finish).toBe("Matte");
    expect(brimRow.hexPalette).toContain("#B05B35");
    expect(brimRow.quantityOnHand).toBe("1.75 yd");

    const html = buildMakerSpecSheetHtml({
      draft: draftV2,
      project,
      blueprint: bucketHat,
      references: [SAMPLE_REFERENCES[0]],
      materialsById,
    });
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("@media print");
    expect(html).toContain("Field Bucket Prototype");
    expect(html).toContain("#B05B35");
    expect(html).toContain("1.75 yd");
    expect(html).toContain("Contrast topstitching around brim edge.");
  });
});
