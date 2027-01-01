import { describe, expect, it } from "vitest";
import { getBlueprint } from "@/blueprints/registry";
import { SAMPLE_MATERIALS } from "@/data/materials";
import { SAMPLE_REFERENCES } from "@/data/sample-references";
import {
  compileDesignBrief,
  evaluateDesignCompatibility,
  isMaterialCompatibleWithZone,
  wcagContrastRatio,
} from "@/lib/composer";
import { DEFAULT_STYLE_PRESET } from "@/types";

describe("composer compatibility & design brief compiler", () => {
  const bucketHat = getBlueprint("bucket-hat");
  const materialsById = new Map(SAMPLE_MATERIALS.map((m) => [m.id, m]));
  const referencesById = new Map(SAMPLE_REFERENCES.map((r) => [r.id, r]));

  const canvas = SAMPLE_MATERIALS.find((m) => m.materialType === "canvas")!;
  const denim = SAMPLE_MATERIALS.find((m) => m.materialType === "denim")!;
  const veneer = SAMPLE_MATERIALS.find((m) => m.materialType === "wood-veneer")!;

  it("treats textile subtypes (canvas, denim) as compatible with fabric zones and flags wood-veneer", () => {
    const crown = bucketHat.zones.find((z) => z.id === "crown")!;
    expect(isMaterialCompatibleWithZone(canvas, crown)).toBe(true);
    expect(isMaterialCompatibleWithZone(denim, crown)).toBe(true);
    expect(isMaterialCompatibleWithZone(veneer, crown)).toBe(false);
  });

  it("catches missing required zones and flags mismatched materials & blueprint rules", () => {
    const partial = evaluateDesignCompatibility(
      bucketHat,
      [{ zoneId: "crown", materialId: canvas.id }],
      materialsById,
    );
    expect(partial.readyToGenerate).toBe(false);
    expect(partial.missingRequiredZones.map((z) => z.id)).toEqual(["side-panel", "brim"]);

    // Assign all 3 required zones, including a mismatched wood-veneer on brim
    const complete = evaluateDesignCompatibility(
      bucketHat,
      [
        { zoneId: "crown", materialId: canvas.id },
        { zoneId: "side-panel", materialId: canvas.id },
        { zoneId: "brim", materialId: veneer.id },
      ],
      materialsById,
    );
    expect(complete.readyToGenerate).toBe(true);
    expect(complete.mismatchedZoneIds.has("brim")).toBe(true);
    // Blueprint rule: brim filled without interfacing + identical crown/side-panel contrast
    expect(complete.advisories.some((a) => a.id === "brim-needs-interfacing")).toBe(true);
    expect(complete.advisories.some((a) => a.id === "crown-side-contrast")).toBe(true);
  });

  it("computes WCAG contrast ratios accurately", () => {
    expect(wcagContrastRatio("#000000", "#FFFFFF")).toBe(21);
    expect(wcagContrastRatio("#A8552F", "#A8552F")).toBe(1);
  });

  it("compiles structured JSON and human-readable prompt that updates when a swatch swaps", () => {
    const primaryRef = SAMPLE_REFERENCES[0];
    const baseInput = {
      projectTitle: "Field Bucket Prototype",
      blueprint: bucketHat,
      projectReferences: [{ referenceId: primaryRef.id, role: "silhouette" as const, isPrimary: true, pins: [] }],
      zoneMaterials: [
        { zoneId: "crown", materialId: canvas.id },
        { zoneId: "side-panel", materialId: denim.id },
        { zoneId: "brim", materialId: canvas.id },
      ],
      stylePreset: { ...DEFAULT_STYLE_PRESET, viewAngleMode: "front-side" as const },
      makerNotes: "Contrast topstitching around brim edge, relaxed unstructured crown.",
      referencesById,
      materialsById,
    };

    const brief1 = compileDesignBrief(baseInput);
    expect(brief1.structured.readiness.readyToGenerate).toBe(true);
    expect(brief1.structured.draftSettings.angles).toHaveLength(2);
    expect(brief1.prompt).toContain("12 oz Terracotta Duck Canvas");
    expect(brief1.prompt).toContain("#B05B35");
    expect(brief1.prompt).toContain("Contrast topstitching around brim edge");

    // Swap brim swatch from canvas to denim -> brief updates live
    const brief2 = compileDesignBrief({
      ...baseInput,
      zoneMaterials: [
        { zoneId: "crown", materialId: canvas.id },
        { zoneId: "side-panel", materialId: denim.id },
        { zoneId: "brim", materialId: denim.id },
      ],
    });
    const brim1 = brief1.structured.zones.find((z) => z.zoneId === "brim")!;
    const brim2 = brief2.structured.zones.find((z) => z.zoneId === "brim")!;
    expect(brim1.assignedMaterial?.id).toBe(canvas.id);
    expect(brim2.assignedMaterial?.id).toBe(denim.id);
    expect(brief2.prompt).toContain(`Brim (outer): ${denim.name}`);
  });
});
