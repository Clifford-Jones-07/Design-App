import type { MaterialFinish, MaterialSwatch, MaterialType, QuantityUnit } from "@/types";

export interface MaterialTypeMeta {
  id: MaterialType;
  label: string;
  group: "Textiles & Soft Goods" | "Wood & Finishes" | "Ceramics & Stone" | "Metal & Hardware";
  defaultUnit: QuantityUnit;
  /** Broad blueprint-compatibility family (e.g. canvas/denim/lining map to fabric). */
  blueprintFamily: MaterialType;
}

export const MATERIAL_TYPE_META: Record<MaterialType, MaterialTypeMeta> = {
  fabric: { id: "fabric", label: "Woven Fabric", group: "Textiles & Soft Goods", defaultUnit: "yd", blueprintFamily: "fabric" },
  canvas: { id: "canvas", label: "Canvas", group: "Textiles & Soft Goods", defaultUnit: "yd", blueprintFamily: "fabric" },
  denim: { id: "denim", label: "Denim", group: "Textiles & Soft Goods", defaultUnit: "yd", blueprintFamily: "fabric" },
  lining: { id: "lining", label: "Lining", group: "Textiles & Soft Goods", defaultUnit: "yd", blueprintFamily: "fabric" },
  interfacing: { id: "interfacing", label: "Interfacing", group: "Textiles & Soft Goods", defaultUnit: "yd", blueprintFamily: "interfacing" },
  trim: { id: "trim", label: "Trim", group: "Textiles & Soft Goods", defaultUnit: "yd", blueprintFamily: "trim" },
  thread: { id: "thread", label: "Thread", group: "Textiles & Soft Goods", defaultUnit: "spool", blueprintFamily: "thread" },
  wood: { id: "wood", label: "Wood", group: "Wood & Finishes", defaultUnit: "sq-ft", blueprintFamily: "wood" },
  "wood-veneer": { id: "wood-veneer", label: "Wood Veneer", group: "Wood & Finishes", defaultUnit: "sq-ft", blueprintFamily: "wood-veneer" },
  stain: { id: "stain", label: "Stain", group: "Wood & Finishes", defaultUnit: "oz", blueprintFamily: "stain" },
  paint: { id: "paint", label: "Paint", group: "Wood & Finishes", defaultUnit: "oz", blueprintFamily: "paint" },
  ceramic: { id: "ceramic", label: "Clay / Ceramic", group: "Ceramics & Stone", defaultUnit: "lb", blueprintFamily: "ceramic" },
  glaze: { id: "glaze", label: "Glaze", group: "Ceramics & Stone", defaultUnit: "oz", blueprintFamily: "glaze" },
  stone: { id: "stone", label: "Stone", group: "Ceramics & Stone", defaultUnit: "sq-ft", blueprintFamily: "stone" },
  metal: { id: "metal", label: "Metal", group: "Metal & Hardware", defaultUnit: "sq-ft", blueprintFamily: "metal" },
  hardware: { id: "hardware", label: "Metal Hardware", group: "Metal & Hardware", defaultUnit: "piece", blueprintFamily: "hardware" },
  other: { id: "other", label: "Other", group: "Metal & Hardware", defaultUnit: "piece", blueprintFamily: "other" },
};

export const MATERIAL_TYPE_GROUPS: MaterialTypeMeta["group"][] = [
  "Textiles & Soft Goods",
  "Wood & Finishes",
  "Ceramics & Stone",
  "Metal & Hardware",
];

export const MATERIAL_FINISH_LABELS: Record<MaterialFinish, string> = {
  matte: "Matte",
  satin: "Satin",
  gloss: "Glossy",
  textured: "Textured",
  brushed: "Brushed",
  raw: "Raw",
  other: "Other",
};

export const QUANTITY_UNIT_LABELS: Record<QuantityUnit, { short: string; label: string }> = {
  yd: { short: "yd", label: "Yards (yd)" },
  "sq-ft": { short: "sq ft", label: "Square feet (sq ft)" },
  oz: { short: "oz", label: "Ounces (oz)" },
  piece: { short: "pcs", label: "Pieces" },
  spool: { short: "spool", label: "Spools" },
  m: { short: "m", label: "Meters (m)" },
  "sq-m": { short: "sq m", label: "Square meters (sq m)" },
  in: { short: "in", label: "Inches (in)" },
  cm: { short: "cm", label: "Centimeters (cm)" },
  ft: { short: "ft", label: "Feet (ft)" },
  ml: { short: "ml", label: "Milliliters (ml)" },
  g: { short: "g", label: "Grams (g)" },
  lb: { short: "lb", label: "Pounds (lb)" },
};

/** Preferred order for unit selectors so primary craft units appear first. */
export const ORDERED_QUANTITY_UNITS: QuantityUnit[] = [
  "yd",
  "sq-ft",
  "oz",
  "piece",
  "spool",
  "m",
  "sq-m",
  "ft",
  "in",
  "cm",
  "lb",
  "g",
  "ml",
];

export function formatQuantity(amount: number, unit: QuantityUnit): string {
  const formatted = Number.isInteger(amount) ? String(amount) : String(Number(amount.toFixed(2)));
  const unitLabel = unit === "piece" ? (amount === 1 ? "pc" : "pcs") : QUANTITY_UNIT_LABELS[unit].short;
  return `${formatted} ${unitLabel}`;
}

/**
 * Starter material swatches seeded once on first boot so the Materials-on-Hand
 * library is immediately inspectable and filterable across crafts.
 */
export const SAMPLE_MATERIALS: MaterialSwatch[] = [
  {
    id: "sample-mat-terracotta-canvas",
    name: "12 oz Terracotta Duck Canvas",
    materialType: "canvas",
    colorPalette: [
      { hex: "#B05B35", name: "Terracotta", weight: 0.56 },
      { hex: "#8E4424", name: "Rust", weight: 0.24 },
      { hex: "#CFA07E", name: "Sand", weight: 0.14 },
      { hex: "#4D2C1D", name: "Walnut", weight: 0.06 },
    ],
    finish: "matte",
    textureNotes: "Tightly woven 12 oz cotton duck with dry hand and crisp fold memory; holds brim structure well.",
    quantityOnHand: 1.75,
    unit: "yd",
    stockStatus: "in-stock",
    photoUrl: "/sample-assets/materials/terracotta-canvas.svg",
    thumbnailUrl: "/sample-assets/materials/terracotta-canvas.svg",
    isSample: true,
    originalFilename: "terracotta-canvas.svg",
    mimeType: "image/svg+xml",
    ownerId: "local-studio",
    createdAt: "2026-12-31T18:10:00.000Z",
    updatedAt: "2026-12-31T18:10:00.000Z",
  },
  {
    id: "sample-mat-indigo-denim",
    name: "11 oz Raw Indigo Twill Denim",
    materialType: "denim",
    colorPalette: [
      { hex: "#2E4057", name: "Indigo", weight: 0.52 },
      { hex: "#465C78", name: "Denim", weight: 0.26 },
      { hex: "#D9CFC0", name: "Linen", weight: 0.14 },
      { hex: "#1E2A38", name: "Charcoal", weight: 0.08 },
    ],
    finish: "raw",
    textureNotes: "Right-hand 3x1 twill weave with subtle ecru weft slub; pre-wash before sewing if mixing with light lining.",
    quantityOnHand: 0.5,
    unit: "yd",
    stockStatus: "low",
    photoUrl: "/sample-assets/materials/indigo-denim.svg",
    thumbnailUrl: "/sample-assets/materials/indigo-denim.svg",
    isSample: true,
    originalFilename: "indigo-denim.svg",
    mimeType: "image/svg+xml",
    ownerId: "local-studio",
    createdAt: "2026-12-31T17:45:00.000Z",
    updatedAt: "2026-12-31T17:45:00.000Z",
  },
  {
    id: "sample-mat-walnut-veneer",
    name: "Bookmatched American Walnut Veneer",
    materialType: "wood-veneer",
    colorPalette: [
      { hex: "#5C402C", name: "Walnut", weight: 0.48 },
      { hex: "#7E593E", name: "Bronze", weight: 0.28 },
      { hex: "#3B281B", name: "Charcoal", weight: 0.16 },
      { hex: "#A88462", name: "Sand", weight: 0.08 },
    ],
    finish: "satin",
    textureNotes: "0.6 mm flat-cut walnut veneer sheets with straight cathedral grain; ready for oil or matte lacquer.",
    quantityOnHand: 6,
    unit: "sq-ft",
    stockStatus: "in-stock",
    photoUrl: "/sample-assets/materials/walnut-veneer.svg",
    thumbnailUrl: "/sample-assets/materials/walnut-veneer.svg",
    isSample: true,
    originalFilename: "walnut-veneer.svg",
    mimeType: "image/svg+xml",
    ownerId: "local-studio",
    createdAt: "2026-12-31T17:15:00.000Z",
    updatedAt: "2026-12-31T17:15:00.000Z",
  },
];
