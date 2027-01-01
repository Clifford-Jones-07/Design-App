import type { ReferenceImage } from "@/types";

/**
 * Starter reference records seeded once on first boot so the Library is
 * immediately testable. Each record carries `isSample: true` and uses a
 * bundled illustration under `public/sample-assets/references/`.
 */
export const SAMPLE_REFERENCES: ReferenceImage[] = [
  {
    id: "sample-ref-wide-brim-bucket",
    title: "Wide-Brim Field Bucket",
    category: "headwear",
    tags: ["wide-brim", "topstitched", "structured"],
    imageUrl: "/sample-assets/references/wide-brim-bucket.svg",
    silhouetteNotes:
      "Flat circular crown with slight taper on the side panel and a 3.25 in downward-sloping brim stabilized by dense concentric topstitching.",
    pins: [
      {
        id: "pin-brim-slope",
        x: 0.72,
        y: 0.72,
        note: "Match this downward brim slope & 6-row topstitching",
        zoneId: "brim",
      },
      {
        id: "pin-crown-seam",
        x: 0.5,
        y: 0.28,
        note: "Crisp topstitched seam join between crown and side panel",
        zoneId: "crown",
      },
    ],
    isSample: true,
    originalFilename: "wide-brim-bucket.svg",
    mimeType: "image/svg+xml",
    ownerId: "local-studio",
    createdAt: "2026-12-31T18:00:00.000Z",
    updatedAt: "2026-12-31T18:00:00.000Z",
  },
  {
    id: "sample-ref-patchwork-bucket",
    title: "Relaxed Patchwork Bucket",
    category: "headwear",
    tags: ["patchwork", "soft-brim", "minimalist"],
    imageUrl: "/sample-assets/references/patchwork-bucket.svg",
    silhouetteNotes:
      "Softer unstructured silhouette with alternating color-blocked side panels and a shorter, gently relaxed brim edge.",
    pins: [
      {
        id: "pin-panel-contrast",
        x: 0.45,
        y: 0.46,
        note: "Keep alternating fabric contrast across middle band panels",
        zoneId: "side-panel",
      },
    ],
    isSample: true,
    originalFilename: "patchwork-bucket.svg",
    mimeType: "image/svg+xml",
    ownerId: "local-studio",
    createdAt: "2026-12-31T17:30:00.000Z",
    updatedAt: "2026-12-31T17:30:00.000Z",
  },
  {
    id: "sample-ref-utility-tote",
    title: "Box-Gusset Utility Tote",
    category: "apparel",
    tags: ["minimalist", "heavy-canvas", "utility"],
    imageUrl: "/sample-assets/references/minimal-tote.svg",
    silhouetteNotes:
      "Squared bottom gusset with continuous webbing straps running to the base seam for clean structural load support.",
    pins: [
      {
        id: "pin-gusset-base",
        x: 0.5,
        y: 0.76,
        note: "Reinforced contrast base gusset seam",
      },
    ],
    isSample: true,
    originalFilename: "minimal-tote.svg",
    mimeType: "image/svg+xml",
    ownerId: "local-studio",
    createdAt: "2026-12-31T17:00:00.000Z",
    updatedAt: "2026-12-31T17:00:00.000Z",
  },
];
