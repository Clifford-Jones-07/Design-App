import type { Id, IsoDateString, PaletteColor, QuantityUnit } from "./common";

/**
 * Material families a swatch can belong to. Blueprints reference these in
 * `compatibleMaterialTypes`, so add new families here before using them in JSON.
 */
export const MATERIAL_TYPES = [
  "fabric",
  "canvas",
  "denim",
  "lining",
  "interfacing",
  "trim",
  "thread",
  "wood",
  "wood-veneer",
  "stain",
  "paint",
  "ceramic",
  "glaze",
  "stone",
  "metal",
  "hardware",
  "other",
] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

/** Surface finish descriptors. */
export const MATERIAL_FINISHES = [
  "matte",
  "satin",
  "gloss",
  "textured",
  "brushed",
  "raw",
  "other",
] as const;
export type MaterialFinish = (typeof MATERIAL_FINISHES)[number];

/** Quick inventory availability state for maker materials. */
export const MATERIAL_STOCK_STATUSES = ["in-stock", "low", "out-of-stock"] as const;
export type MaterialStockStatus = (typeof MATERIAL_STOCK_STATUSES)[number];

/** A photographed material the maker has on hand. */
export interface MaterialSwatch {
  id: Id;
  name: string;
  materialType: MaterialType;
  /** Dominant colors (auto-extracted from the photo, user-editable). */
  colorPalette: PaletteColor[];
  finish: MaterialFinish;
  /** Free-text: weave, weight, grain, pattern scale, nap, etc. */
  textureNotes: string;
  quantityOnHand: number;
  unit: QuantityUnit;
  stockStatus: MaterialStockStatus;
  photoUrl: string;
  /** Optional optimized thumbnail URL for grid rendering. */
  thumbnailUrl?: string;
  /** Marks bundled starter/sample records so the UI labels them clearly. */
  isSample?: boolean;
  originalFilename?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  ownerId?: string;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}
