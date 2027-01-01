import type { ProductBlueprint, ProductCategory } from "@/types";
import { validateBlueprint } from "@/lib/validators/blueprint";

import bucketHat from "./headwear/bucket-hat.json";

/**
 * Blueprint registry — the single entry point the app uses to discover products.
 *
 * To add a product: drop a JSON file in src/blueprints/<category>/ and add one
 * line to BLUEPRINT_SOURCES below. Nothing else in the app should need to change.
 *
 * Static imports (rather than fs reads) keep the registry usable in both server
 * and client components and let the bundler tree-shake.
 */
export const BLUEPRINT_SOURCES: ReadonlyArray<{ source: string; data: unknown }> = [
  { source: "headwear/bucket-hat.json", data: bucketHat },
  // { source: "apparel/tote-bag.json", data: toteBag },
  // { source: "furniture-decor/end-table.json", data: endTable },
];

export interface BlueprintLoadError {
  source: string;
  errors: string[];
}

export interface BlueprintRegistry {
  blueprints: ReadonlyMap<string, ProductBlueprint>;
  errors: BlueprintLoadError[];
}

/**
 * Validate a list of raw blueprint sources and build a registry.
 * Invalid blueprints are excluded and reported in `errors` instead of crashing the app.
 */
export function buildBlueprintRegistry(
  sources: ReadonlyArray<{ source: string; data: unknown }>,
): BlueprintRegistry {
  const blueprints = new Map<string, ProductBlueprint>();
  const errors: BlueprintLoadError[] = [];

  for (const { source, data } of sources) {
    const result = validateBlueprint(data);
    if (!result.ok) {
      errors.push({ source, errors: result.errors });
      continue;
    }
    if (blueprints.has(result.blueprint.id)) {
      errors.push({ source, errors: [`duplicate blueprint id "${result.blueprint.id}"`] });
      continue;
    }
    blueprints.set(result.blueprint.id, result.blueprint);
  }

  return { blueprints, errors };
}

let cached: BlueprintRegistry | null = null;

/** The app-wide registry built from BLUEPRINT_SOURCES (validated once, then cached). */
export function getBlueprintRegistry(): BlueprintRegistry {
  if (!cached) {
    cached = buildBlueprintRegistry(BLUEPRINT_SOURCES);
    if (cached.errors.length > 0) {
      console.error("[blueprints] invalid blueprints skipped:", cached.errors);
    }
  }
  return cached;
}

/** All valid blueprints, optionally filtered by category. */
export function listBlueprints(category?: ProductCategory): ProductBlueprint[] {
  const all = [...getBlueprintRegistry().blueprints.values()];
  return category ? all.filter((bp) => bp.category === category) : all;
}

/** Look up a blueprint by id; returns undefined if missing or invalid. */
export function findBlueprint(id: string): ProductBlueprint | undefined {
  return getBlueprintRegistry().blueprints.get(id);
}

/** Look up a blueprint by id; throws if missing or invalid. */
export function getBlueprint(id: string): ProductBlueprint {
  const bp = findBlueprint(id);
  if (!bp) throw new Error(`Blueprint "${id}" not found or failed validation.`);
  return bp;
}
