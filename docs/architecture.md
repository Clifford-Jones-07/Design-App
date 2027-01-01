# Architecture

Material-to-Draft Studio is a single Next.js (App Router) + TypeScript app. All product-specific knowledge lives in **JSON blueprints**. The core UI, database, and prompt compiler read blueprints and never name a specific product.

```mermaid
flowchart LR
  JSON["src/blueprints/<category>/<id>.json"] --> REG["registry.ts"]
  VAL["lib/validators/blueprint.ts (zod)"] --> REG
  REG --> UI["Studio / Library UI"]
  REG --> PROMPT["Prompt compiler (later)"]
  REG --> RULES["Compatibility warnings (later)"]
  TYPES["src/types"] -.-> VAL
  TYPES -.-> UI
```

## Layers

| Folder | Responsibility |
|---|---|
| `src/types/` | Hand-written shared domain types (`ProductBlueprint`, `MaterialSwatch`, `ReferenceImage`, `DesignProject`, `DesignDraft`, …). These are the source of truth. |
| `src/lib/validators/` | Runtime zod schemas. `productBlueprintSchema` is checked against `ProductBlueprint` with `satisfies`, so the schema and the type can't silently drift apart. It also runs cross-field checks: unique IDs, rules only point to existing zones, and at least one zone is required. |
| `src/blueprints/` | Blueprint JSON files (one folder per `ProductCategory`) plus `registry.ts`. |
| `src/lib/storage/` | *(later)* Storage adapter interface: SQLite via Drizzle plus local disk now, swappable for cloud. |
| `src/lib/ai/` | *(later)* `DraftEngine` adapter interface: `mock` first, then real providers. |
| `src/app/api/*` | *(later)* Route handlers for drafts, materials, references. |

## Blueprint registry

`registry.ts` statically imports each blueprint JSON file and lists it in `BLUEPRINT_SOURCES`. On first access it validates every entry with `validateBlueprint()` and caches the result.

- Invalid blueprints are **skipped and reported** in `registry.errors` (and logged). They never crash the app.
- Duplicate blueprint IDs are rejected.
- API: `listBlueprints(category?)`, `findBlueprint(id)`, `getBlueprint(id)` (throws), `buildBlueprintRegistry(sources)` (pure, used in tests).

Static imports keep the registry usable in both server and client components, with no `fs` access.

## Adding a new product (apparel / furniture-decor)

1. **Create the JSON** at `src/blueprints/<category>/<id>.json`, for example `apparel/tote-bag.json` or `furniture-decor/end-table.json`. `category` must be one of `headwear | apparel | furniture-decor`.
2. **Define zones.** Each zone has a kebab-case `id`, `label`, `role` (`outer | inner | structural | accent | hardware`), `required`, `compatibleMaterialTypes`, `notes`, and optionally `estimatedQuantity`. Examples:
   - Tote: `body-front`, `body-back`, `gusset`, `straps` (fabric/trim), `lining`, `interfacing`, `hardware` (rivets, magnetic snap).
   - End table: `tabletop` (wood/wood-veneer/stone), `legs` (wood/metal), `apron`, `finish` (stain/paint), `hardware`.
3. **Set `defaultViewAngles`** for the turnaround viewer, and `dimensionUnits`. Furniture would typically use `length: "in"` and `materialQuantity: "sq-ft"`.
4. **Optionally add** `measurements` (product-specific input fields), `compatibilityRules`, and `promptHints`.
5. **Register it** with one import and one entry in `BLUEPRINT_SOURCES` in `registry.ts`.
6. **Run `npm run verify`.** The registry test asserts that every registered blueprint validates.

No UI, database, or API code changes are needed for a new product within an existing category.

### When a blueprint needs something new

- **New material family** (e.g., `leather`, `resin`): add it to `MATERIAL_TYPES` in `src/types/material.ts`.
- **New rule kind**: add a variant to `CompatibilityRule` in `src/types/blueprint.ts` and the matching schema branch in `src/lib/validators/blueprint.ts`. The `satisfies` check will flag any mismatch. Then implement its evaluator (in a later phase).
- **New product category**: add it to `PRODUCT_CATEGORIES` in `src/types/common.ts` and create the folder.
- **Breaking blueprint shape changes**: bump the blueprint's `version` and handle migration in the registry.

## Data model links

- `DesignProject` → `blueprintId`, `references[]` (`referenceId` + role + pins), current `zoneMaterials[]` (`zoneId` → `materialId`), `stylePreset`.
- `DesignDraft` is an immutable snapshot per `version`: `selectedReferenceIds`, `zoneMaterials`, `stylePreset`, `compiledPrompt`, `outputImageUrl`, `turnaroundFrames[]`, `engineId`, `notes`. Comparing v1 with v2 means diffing two drafts.
- `zoneId` values always come from the project's blueprint. Projects store IDs only and never copy zone definitions.
