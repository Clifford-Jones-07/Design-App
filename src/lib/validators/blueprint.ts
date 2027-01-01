import { z } from "zod";
import {
  LENGTH_UNITS,
  MATERIAL_TYPES,
  PRODUCT_CATEGORIES,
  QUANTITY_UNITS,
  ZONE_ROLES,
  type ProductBlueprint,
} from "@/types";

/**
 * Runtime schema for blueprint JSON files.
 * Objects are strict so typos in JSON keys fail loudly instead of being ignored.
 * The `satisfies` check at the bottom keeps this schema in lockstep with the
 * hand-written `ProductBlueprint` type in src/types.
 */

const kebabId = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be kebab-case (e.g. \"side-panel\")");

const severity = z.enum(["info", "warning"]);

export const blueprintZoneSchema = z.strictObject({
  id: kebabId,
  label: z.string().min(1),
  role: z.enum(ZONE_ROLES),
  required: z.boolean(),
  compatibleMaterialTypes: z.array(z.enum(MATERIAL_TYPES)).min(1),
  notes: z.string(),
  estimatedQuantity: z
    .strictObject({
      amount: z.number().positive(),
      unit: z.enum(QUANTITY_UNITS),
    })
    .optional(),
});

export const viewAngleSchema = z.strictObject({
  id: kebabId,
  label: z.string().min(1),
  azimuthDeg: z.number().min(0).lt(360),
  elevationDeg: z.number().min(-90).max(90),
});

export const dimensionUnitsSchema = z.strictObject({
  length: z.enum(LENGTH_UNITS),
  alternateLength: z.array(z.enum(LENGTH_UNITS)).optional(),
  materialQuantity: z.enum(QUANTITY_UNITS),
});

export const measurementFieldSchema = z
  .strictObject({
    id: kebabId,
    label: z.string().min(1),
    defaultValue: z.number().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    notes: z.string().optional(),
  })
  .refine((m) => m.min === undefined || m.max === undefined || m.min <= m.max, {
    message: "min must be <= max",
  });

export const compatibilityRuleSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    id: kebabId,
    kind: z.literal("requires-companion-zone"),
    severity,
    zoneId: kebabId,
    companionZoneId: kebabId,
    message: z.string().min(1),
  }),
  z.strictObject({
    id: kebabId,
    kind: z.literal("min-contrast"),
    severity,
    zoneIds: z.tuple([kebabId, kebabId]),
    minRatio: z.number().min(1).max(21),
    message: z.string().min(1),
  }),
  z.strictObject({
    id: kebabId,
    kind: z.literal("max-contrast"),
    severity,
    zoneIds: z.tuple([kebabId, kebabId]),
    maxRatio: z.number().min(1).max(21),
    message: z.string().min(1),
  }),
]);

function findDuplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const v of values) (seen.has(v) ? dupes : seen).add(v);
  return [...dupes];
}

export const productBlueprintSchema = z
  .strictObject({
    id: kebabId,
    name: z.string().min(1),
    category: z.enum(PRODUCT_CATEGORIES),
    version: z.number().int().positive(),
    description: z.string().optional(),
    zones: z.array(blueprintZoneSchema).min(1),
    defaultViewAngles: z.array(viewAngleSchema).min(1),
    dimensionUnits: dimensionUnitsSchema,
    measurements: z.array(measurementFieldSchema).optional(),
    compatibilityRules: z.array(compatibilityRuleSchema).optional(),
    promptHints: z.array(z.string().min(1)).optional(),
  })
  .superRefine((bp, ctx) => {
    // Cross-field integrity checks that a plain shape schema can't express.
    const zoneIds = bp.zones.map((z) => z.id);
    const zoneIdSet = new Set(zoneIds);

    for (const d of findDuplicates(zoneIds)) {
      ctx.addIssue({ code: "custom", path: ["zones"], message: `duplicate zone id "${d}"` });
    }
    for (const d of findDuplicates(bp.defaultViewAngles.map((a) => a.id))) {
      ctx.addIssue({ code: "custom", path: ["defaultViewAngles"], message: `duplicate view angle id "${d}"` });
    }
    for (const d of findDuplicates((bp.measurements ?? []).map((m) => m.id))) {
      ctx.addIssue({ code: "custom", path: ["measurements"], message: `duplicate measurement id "${d}"` });
    }
    if (!bp.zones.some((z) => z.required)) {
      ctx.addIssue({ code: "custom", path: ["zones"], message: "at least one zone must be required" });
    }

    (bp.compatibilityRules ?? []).forEach((rule, i) => {
      const referenced =
        rule.kind === "requires-companion-zone" ? [rule.zoneId, rule.companionZoneId] : rule.zoneIds;
      for (const zid of referenced) {
        if (!zoneIdSet.has(zid)) {
          ctx.addIssue({
            code: "custom",
            path: ["compatibilityRules", i],
            message: `rule "${rule.id}" references unknown zone "${zid}"`,
          });
        }
      }
    });
    for (const d of findDuplicates((bp.compatibilityRules ?? []).map((r) => r.id))) {
      ctx.addIssue({ code: "custom", path: ["compatibilityRules"], message: `duplicate rule id "${d}"` });
    }
  }) satisfies z.ZodType<ProductBlueprint>;

export type BlueprintValidationResult =
  | { ok: true; blueprint: ProductBlueprint }
  | { ok: false; errors: string[] };

/** Safely validate unknown input (e.g. parsed JSON) as a ProductBlueprint. Never throws. */
export function validateBlueprint(input: unknown): BlueprintValidationResult {
  const result = productBlueprintSchema.safeParse(input);
  if (result.success) return { ok: true, blueprint: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((issue) => {
      const path = issue.path.length ? issue.path.join(".") : "(root)";
      return `${path}: ${issue.message}`;
    }),
  };
}
