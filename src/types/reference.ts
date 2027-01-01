import type { Id, IsoDateString, ProductCategory } from "./common";

/** An inspiration image stored in the Library. */
export interface ReferenceImage {
  id: Id;
  title: string;
  category: ProductCategory;
  tags: string[];
  imageUrl: string;
  /** What to take from this image: silhouette, proportions, structure. */
  silhouetteNotes: string;
  createdAt: IsoDateString;
}

/** How a reference is used inside a specific project (spec 4.4). */
export const REFERENCE_ROLES = ["silhouette", "structure", "detail", "mood"] as const;
export type ReferenceRole = (typeof REFERENCE_ROLES)[number];

/** An optional pin dropped on a reference image to call out a detail. */
export interface PinAnnotation {
  id: Id;
  /** Normalized coordinates, 0–1, relative to image width/height. */
  x: number;
  y: number;
  note: string;
  /** Optionally ties the pin to a blueprint zone. */
  zoneId?: Id;
}
