import type { ProductCategory } from "@/types";

/**
 * Display metadata for product categories. Which blueprints exist per category
 * comes from the registry — categories with no registered blueprints render as
 * "coming soon" automatically.
 */
export interface CategoryMeta {
  id: ProductCategory;
  label: string;
  description: string;
  /** Example products shown on locked / empty categories. */
  examples: string[];
  /** Key into the category icon map in components/layout/category-icon.tsx. */
  icon: "hat" | "shirt" | "armchair";
}

export const CATEGORY_META: Record<ProductCategory, CategoryMeta> = {
  headwear: {
    id: "headwear",
    label: "Headwear",
    description: "Hats and caps assembled from fabric panels.",
    examples: ["Bucket hats", "Baseball caps", "Berets"],
    icon: "hat",
  },
  apparel: {
    id: "apparel",
    label: "Apparel",
    description: "Garments and soft goods — outer shell, lining, trims and hardware.",
    examples: ["Jackets", "Totes", "Tees"],
    icon: "shirt",
  },
  "furniture-decor": {
    id: "furniture-decor",
    label: "Small Furniture & Decor",
    description: "Wood, stone, ceramic and finished pieces for the home.",
    examples: ["End tables", "Vases", "Planters"],
    icon: "armchair",
  },
};
