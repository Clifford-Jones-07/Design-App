# Material-to-Draft Studio — Product Spec (Locked Design Decisions)

> Working name; may change. Last updated: 2026-12-31.

## Product Vision
A web app that lets makers combine **reference images** (silhouette, shape, structural style) with **photos of materials on hand** (fabrics, interfacing, trims, thread, veneers, stains, ceramics, glazes, stone, hardware…) to generate a **draft preview of the finished product** before building it.

- **MVP product:** Bucket Hat — zones: Crown/Top, Side Panel/Middle, Brim, Lining, Interfacing/Stiffener, Topstitching/Trim.
- **Future (structurally supported, not built):** apparel (jackets, totes, tees) and furniture/home decor (end tables, vases, planters).
- **Architectural rule:** No "bucket hat" hardcoding in core UI or DB logic. Zones, metadata fields, and material compatibility rules are driven by JSON blueprints in `src/blueprints/`.

---

## 1. UI — Visual Aesthetic & Feel

| # | Decision | Choice |
|---|----------|--------|
| 1.1 | Color theme & vibe | **C — Warm tactile craft aesthetic.** Linen / kraft-paper / terracotta tones with subtle texture. Swatch and draft display areas use a neutral surround so material colors read accurately. |
| 1.2 | Density | **C — Hybrid.** Airy canvas & gallery; denser collapsible inspector for zones and material metadata. |
| 1.3 | Typography & icons | **B — Editorial craft serif headings + clean sans UI**, with technical mono accents for measurements, yardage, and spec callouts. |

## 2. Style — Draft Output & Rendering

| # | Decision | Choice |
|---|----------|--------|
| 2.1 | Primary draft look | **D — Toggleable per draft.** Photoreal default; sketch and technical-spec modes as blueprint-driven render presets. |
| 2.2 | Viewing context | **Custom — Hybrid of A + B plus 3D-style turnaround.** Clean solid/seamless backdrop by default, optional lifestyle/in-use scene presets, and a **rotatable "3D-style" turnaround viewer** to spin the product. |
| 2.3 | Material fidelity | **Custom — Strict preservation by default.** The AI only deviates when the user explicitly selects a creative-freedom level; stylization latitude scales with the chosen level. |

**Implementation notes**
- **Turnaround (2.2):** MVP renders a sequence of generated angle frames (angles defined per blueprint via `defaultViewAngles`) shown in a drag/swipe-to-rotate spin viewer. True 3D mesh/model viewing is a possible later upgrade; the data model stores frames per angle so it can evolve.
- **Creative freedom levels (2.3):** `strict` (default) → `subtle` → `balanced` → `expressive`. Each level maps to prompt-template instructions. Strict mode preserves swatch color, pattern scale, and texture and flags drift.

## 3. Layout — Workspace & Navigation

| # | Decision | Choice |
|---|----------|--------|
| 3.1 | Drafting workflow | **D — Split-screen studio with a guided first-run step rail** (References → Materials → Zones → Generate) that collapses once familiar. |
| 3.2 | Navigation | **A — Slim left sidebar** (Studio, Library, Gallery, Settings), collapsible to icons. |
| 3.3 | Devices & capture | **Custom — Desktop + tablet composing, with photo upload for materials.** Both are first-class composing surfaces (touch-friendly targets, drag & drop + file picker). No mobile-phone-first or live camera capture in MVP. |

**Implementation note (3.3):** Delivered as one responsive Next.js web app optimized for desktop and tablet breakpoints, installable as a PWA for an app-like experience. Native wrappers (e.g., Tauri for desktop, Capacitor for tablet) remain an optional later step.

## 4. Functions — Features, AI Backend & Persistence

| # | Decision | Choice |
|---|----------|--------|
| 4.1 | Stack & storage | **A — Next.js (App Router) + TypeScript + Tailwind.** Local-first: SQLite via Drizzle + local disk image files, behind a storage adapter interface so cloud storage can be swapped in later. |
| 4.2 | Generation engine | **A — Mock/placeholder engine first** behind a pluggable `DraftEngine` adapter; real provider adapter (e.g., Gemini image generation) added later. |
| 4.3 | MVP helper features | **A + B + C + D:** auto-extract color palettes from material photos; quantity-on-hand tracking (yardage/dimensions/units); per-zone compatibility & contrast warnings driven by blueprint rules; side-by-side v1 vs v2 draft comparison. *(PDF spec-sheet export deferred.)* |
| 4.4 | Reference handling | **C — Multiple references, each tagged by role** (silhouette / structure / detail / mood), with optional pin annotations. Full zone masking later. |
| 4.5 | Accounts | **A — Single-user personal studio**; data model keeps owner/project fields so multi-user can be added later. |

---

## Phase Plan (high level)
1. **Phase 1 — Scaffold & core data architecture:** project init, folder hierarchy, shared types, bucket-hat blueprint, registry + validators, architecture doc, type-check/lint/unit test.
2. Later phases — Library (materials/references), Studio composer, mock DraftEngine + prompt compiler, turnaround viewer, gallery & comparison, real AI provider adapter.
