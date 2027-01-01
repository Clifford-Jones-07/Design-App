/**
 * Shared primitives used across blueprints, materials, references and drafts.
 * Kept product-agnostic: nothing here should mention a specific product.
 */

/** Top-level product families. New families require a new entry here + a blueprint folder. */
export const PRODUCT_CATEGORIES = ["headwear", "apparel", "furniture-decor"] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

/** Stable string identifier (kebab-case for blueprints/zones, UUID-like for user records). */
export type Id = string;

/** ISO-8601 timestamp string, e.g. "2026-12-31T21:00:00.000Z". */
export type IsoDateString = string;

/** Length units used for product dimensions and measurements. */
export const LENGTH_UNITS = ["in", "cm", "mm", "ft", "m"] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];

/** Units for tracking material quantity on hand. */
export const QUANTITY_UNITS = [
  "yd",
  "m",
  "in",
  "cm",
  "ft",
  "sq-ft",
  "sq-m",
  "piece",
  "spool",
  "oz",
  "ml",
  "g",
  "lb",
] as const;
export type QuantityUnit = (typeof QUANTITY_UNITS)[number];

/** A single color in a palette, as extracted from a photo or entered by hand. */
export interface PaletteColor {
  /** 6-digit hex, e.g. "#C4703F". */
  hex: string;
  /** Optional human name ("terracotta"). */
  name?: string;
  /** Relative dominance in the source image, 0–1. */
  weight?: number;
}
