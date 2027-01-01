import { z } from "zod";
import {
  MATERIAL_FINISHES,
  MATERIAL_STOCK_STATUSES,
  MATERIAL_TYPES,
  QUANTITY_UNITS,
  type MaterialFinish,
  type MaterialStockStatus,
  type MaterialType,
  type PaletteColor,
  type QuantityUnit,
} from "@/types";

export const MAX_PALETTE_COLORS = 8;

export const paletteColorSchema = z.object({
  hex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code like #A8552F")
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().max(40).optional(),
  weight: z.number().min(0).max(1).optional(),
}) satisfies z.ZodType<PaletteColor>;

export const materialTypeSchema = z.enum(MATERIAL_TYPES) satisfies z.ZodType<MaterialType>;
export const materialFinishSchema = z.enum(MATERIAL_FINISHES) satisfies z.ZodType<MaterialFinish>;
export const quantityUnitSchema = z.enum(QUANTITY_UNITS) satisfies z.ZodType<QuantityUnit>;
export const materialStockStatusSchema = z.enum(
  MATERIAL_STOCK_STATUSES,
) satisfies z.ZodType<MaterialStockStatus>;

export const createMaterialMetaSchema = z.object({
  name: z.string().trim().min(1, "Material name is required").max(120, "Name must be 120 characters or fewer"),
  materialType: materialTypeSchema.default("fabric"),
  colorPalette: z.array(paletteColorSchema).max(MAX_PALETTE_COLORS).default([]),
  finish: materialFinishSchema.default("matte"),
  textureNotes: z.string().trim().max(2000, "Notes must be 2,000 characters or fewer").default(""),
  quantityOnHand: z.coerce
    .number()
    .finite("Quantity must be a valid number")
    .min(0, "Quantity cannot be negative")
    .max(100000, "Quantity is too large")
    .default(1),
  unit: quantityUnitSchema.default("yd"),
  stockStatus: materialStockStatusSchema.optional(),
});

export type CreateMaterialMetaInput = z.infer<typeof createMaterialMetaSchema>;

export const updateMaterialMetaSchema = z
  .object({
    name: z.string().trim().min(1, "Material name is required").max(120).optional(),
    materialType: materialTypeSchema.optional(),
    colorPalette: z.array(paletteColorSchema).max(MAX_PALETTE_COLORS).optional(),
    finish: materialFinishSchema.optional(),
    textureNotes: z.string().trim().max(2000).optional(),
    quantityOnHand: z.coerce.number().finite().min(0).max(100000).optional(),
    unit: quantityUnitSchema.optional(),
    stockStatus: materialStockStatusSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.materialType !== undefined ||
      data.colorPalette !== undefined ||
      data.finish !== undefined ||
      data.textureNotes !== undefined ||
      data.quantityOnHand !== undefined ||
      data.unit !== undefined ||
      data.stockStatus !== undefined,
    { message: "Provide at least one field to update." },
  );

export type UpdateMaterialMetaInput = z.infer<typeof updateMaterialMetaSchema>;

export function deriveDefaultStockStatus(quantityOnHand: number): MaterialStockStatus {
  return quantityOnHand <= 0 ? "out-of-stock" : "in-stock";
}
