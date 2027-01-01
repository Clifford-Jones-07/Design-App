# Multimodal Prompt Templates (`v1.0.0`)

This document defines the versioned multimodal prompt contract compiled by [`src/lib/ai/prompt-compiler.ts`](../src/lib/ai/prompt-compiler.ts) and consumed by every [`DraftEngine`](../src/lib/ai/provider.ts) adapter (both the deterministic `mock-composite` preview engine and server-side live image-generation adapters).

> **Architectural rule:** Templates never hardcode a specific product (such as "bucket hat"). Every zone name, role, default angle, and construction hint is injected dynamically from the active `ProductBlueprint` JSON in `src/blueprints/`.

---

## Template Version

- **Current version:** `1.0.0` (`PROMPT_TEMPLATE_VERSION`)
- Bump the minor version for additive guidance sections and the major version for breaking schema changes to `CompiledDraftRequest`.

---

## 1. Multimodal Input Structure (`CompiledDraftRequest`)

Every generation request carries two synchronized payloads:

1. **Ordered image attachments (`attachments[]`)** — each labeled with a stable slot index (`[REF-1]`, `[SWATCH-1]`, …) so multimodal vision/image models can map text instructions directly to exact attached photos:
   - **Reference images (`kind: "reference"`)**: primary hero reference first (`isPrimary: true`), followed by optional secondary references. Each includes its `role` (`silhouette | structure | detail | mood`) and any normalized `(x, y)` `PinAnnotation` callouts.
   - **Material swatch photos (`kind: "material"`)**: deduplicated set of `MaterialSwatch` photos assigned to at least one blueprint zone, annotated with the list of `zoneIds` where that swatch is applied and its extracted `#RRGGBB` hex palette.
2. **Compiled text prompt (`prompt`) + structured negative constraints (`negativeConstraints[]`)** — assembled deterministically in six ordered blocks below.

---

## 2. Prompt Assembly Blocks

### Block A — Product Base (`PRODUCT`)
Injected from `ProductBlueprint`:
- `blueprint.name`, `blueprint.category`, and `blueprint.promptHints[]` (e.g., structural geometry and seam cues).

### Block B — Reference Cues (`REFERENCES`)
For each selected `ProjectReference` (primary hero first):
- `PRIMARY HERO` vs `SECONDARY` priority label.
- `role` instruction:
  - `silhouette`: follow overall silhouette, proportion ratio, and outer outline.
  - `structure`: follow panel construction, seam placement, and structural stiffness.
  - `detail`: adopt specific trim, stitch, or hardware details called out in notes/pins.
  - `mood`: borrow styling atmosphere and soft visual finish only.
- `silhouetteNotes` + any `PinAnnotation` notes (including linked `zoneId` when present).

### Block C — Per-Zone Material Swatches (`ZONE MATERIALS`)
For every assigned zone in `blueprint.zones` order:
- Zone `label` and `role` (`outer | inner | structural | accent | hardware`).
- Assigned `MaterialSwatch`:
  - `name`, human `materialType` label, and `finish` (`matte | satin | gloss | textured | brushed | raw | other`).
  - Exact dominant hex palette (`[#RRGGBB, ...]`) from auto-extraction/user edits.
  - `textureNotes` (weave, weight, grain, pattern scale, nap) + optional per-zone `notes`.
  - Explicit attachment tag referencing the corresponding swatch photo (`[SWATCH-N]`).

### Block D — Style, Camera Angle & Lighting (`RENDER & STAGING`)
- **Render mode (`stylePreset.renderMode`)**:
  - `photoreal` — studio product photograph with realistic weave, stitch tension, and natural light falloff.
  - `sketch` — editorial craft marker & ink rendering preserving silhouette proportions and swatch colorways.
  - `technical-spec` — clean flat technical specification drawing with crisp seam and stitch callouts.
- **Camera angle(s) (`stylePreset.viewAngleMode`)**:
  - `single-hero` — first angle from `blueprint.defaultViewAngles` (typically Front `0°`).
  - `front-side` — Front + Side profile (`90°` or closest lateral angle).
  - `turnaround` — full `blueprint.defaultViewAngles` sequence for drag-to-spin preview.
- **Backdrop & lighting (`stylePreset.backdrop` + `stylePreset.viewContext`)**:
  - Studio seamless sweeps (`warm-linen`, `neutral-gray`, `soft-ivory`) or lifestyle scenes (`atelier-table`, `outdoor-natural`).

### Block E — Material Fidelity (`MATERIAL FIDELITY`)
Scales stylization latitude per `docs/spec.md` §2.3:
- `strict` *(default)* — preserve exact swatch hex colors, weave/grain scale, finish, and zone boundaries with zero invented patterns.
- `subtle` — faithful swatch colors and textures with gentle natural drape and lighting harmonization.
- `balanced` — honor material family, palette, and silhouette with light construction polish.
- `expressive` — treat references and swatches as strong creative direction.

### Block F — Maker Notes (`MAKER NOTES`)
Optional free-text workshop notes (e.g., `"contrast topstitching around brim edge, relaxed unstructured crown"`).

---

## 3. Negative Constraints (`NEGATIVE CONSTRAINTS`)

Every compiled request appends explicit guardrails (and passes them as `negativeConstraints[]` for providers with dedicated negative-prompt fields):

1. Do not invent unprovided prints, logos, graphics, text, or watermarks.
2. Do not ignore or bleed across assigned blueprint zone boundaries.
3. Do not substitute unrequested hardware, trims, or materials not listed in `ZONE MATERIALS`.
4. Do not alter the primary hero reference silhouette proportions unless permitted by maker notes.
5. *(When `creativeFreedom === "strict"` or `"subtle"`)* Do not shift assigned swatch hex colors, pattern scale, or surface finish away from the attached material photos.
