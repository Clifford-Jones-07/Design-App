import type { Id, PinAnnotation, ProductCategory, ReferenceImage } from "@/types";
import type { AllowedImageMimeType } from "@/lib/validators/reference";

export interface ReferenceFilter {
  q?: string;
  category?: ProductCategory;
}

export interface CreateReferenceStorageInput {
  title: string;
  category: ProductCategory;
  tags: string[];
  silhouetteNotes: string;
  pins: PinAnnotation[];
  file: {
    bytes: Uint8Array;
    originalFilename: string;
    mimeType: AllowedImageMimeType;
    extension: string;
  };
  ownerId?: string;
}

export interface UpdateReferenceStorageInput {
  title?: string;
  category?: ProductCategory;
  tags?: string[];
  silhouetteNotes?: string;
  pins?: PinAnnotation[];
}

export interface StoredBlob {
  /** Relative storage key (e.g. "references/<uuid>-stem.webp"). */
  storageKey: string;
  /** Publicly addressable URL path to fetch the image. */
  publicUrl: string;
  /** Byte length written. */
  sizeBytes: number;
}

/** Swappable binary image store (local disk today; S3/R2/GCS later). */
export interface BlobStore {
  putReferenceImage(input: {
    bytes: Uint8Array;
    safeFilename: string;
    mimeType: AllowedImageMimeType;
  }): Promise<StoredBlob>;
  getReferenceImage(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null>;
  delete(storageKey: string): Promise<void>;
}

/**
 * Swappable persistence adapter (spec 4.1).
 * Implemented locally with SQLite + Drizzle + local disk; swap for cloud later
 * without changing API routes or UI components.
 */
export interface StorageAdapter {
  listReferences(filter?: ReferenceFilter): Promise<ReferenceImage[]>;
  getReference(id: Id): Promise<ReferenceImage | null>;
  createReference(input: CreateReferenceStorageInput): Promise<ReferenceImage>;
  updateReference(id: Id, patch: UpdateReferenceStorageInput): Promise<ReferenceImage | null>;
  deleteReference(id: Id): Promise<boolean>;
  readReferenceFile(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null>;
  close(): void;
}
