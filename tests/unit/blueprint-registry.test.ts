import { describe, expect, it } from "vitest";
import bucketHatJson from "@/blueprints/headwear/bucket-hat.json";
import {
  BLUEPRINT_SOURCES,
  buildBlueprintRegistry,
  getBlueprint,
  getBlueprintRegistry,
  listBlueprints,
} from "@/blueprints/registry";
import { validateBlueprint } from "@/lib/validators";

describe("blueprint registry", () => {
  it("loads every registered blueprint without validation errors", () => {
    const registry = getBlueprintRegistry();
    expect(registry.errors).toEqual([]);
    expect(registry.blueprints.size).toBe(BLUEPRINT_SOURCES.length);
  });

  it("exposes bucket-hat with all six expected zones", () => {
    const bp = getBlueprint("bucket-hat");
    expect(bp.category).toBe("headwear");
    expect(bp.zones.map((z) => z.id)).toEqual([
      "crown",
      "side-panel",
      "brim",
      "lining",
      "interfacing",
      "topstitching",
    ]);
    expect(bp.zones.filter((z) => z.role === "outer").map((z) => z.id)).toEqual([
      "crown",
      "side-panel",
      "brim",
    ]);
    expect(bp.defaultViewAngles.length).toBeGreaterThan(0);
  });

  it("filters blueprints by category", () => {
    expect(listBlueprints("headwear").map((b) => b.id)).toContain("bucket-hat");
    expect(listBlueprints("furniture-decor")).toEqual([]);
  });

  it("throws for unknown blueprint ids", () => {
    expect(() => getBlueprint("does-not-exist")).toThrow(/not found/);
  });
});

describe("blueprint validation", () => {
  it("accepts bucket-hat.json directly", () => {
    const result = validateBlueprint(bucketHatJson);
    expect(result.ok).toBe(true);
  });

  it("rejects unknown keys, bad enums, and dangling rule references", () => {
    const broken = structuredClone(bucketHatJson) as Record<string, unknown>;
    broken.category = "vehicles";
    broken.typoField = true;
    (broken.compatibilityRules as { companionZoneId?: string }[])[0].companionZoneId = "ghost-zone";

    const result = validateBlueprint(broken);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const text = result.errors.join("\n");
      expect(text).toMatch(/category/);
      expect(text).toMatch(/typoField/);
    }
  });

  it("rejects duplicate zone ids via cross-field checks", () => {
    const dup = structuredClone(bucketHatJson);
    dup.zones[1].id = "crown";
    const result = validateBlueprint(dup);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join("\n")).toMatch(/duplicate zone id "crown"/);
  });

  it("isolates invalid blueprints instead of crashing the registry", () => {
    const registry = buildBlueprintRegistry([
      { source: "good.json", data: bucketHatJson },
      { source: "bad.json", data: { id: "Not Kebab" } },
    ]);
    expect(registry.blueprints.has("bucket-hat")).toBe(true);
    expect(registry.errors).toHaveLength(1);
    expect(registry.errors[0].source).toBe("bad.json");
  });
});
