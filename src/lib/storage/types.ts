import type {
  DesignDraft,
  DesignProject,
  DraftCurationStatus,
  DraftStatus,
  Id,
  MaterialFinish,
  MaterialStockStatus,
  MaterialSwatch,
  MaterialType,
  PaletteColor,
  PinAnnotation,
  ProductCategory,
  ProjectReference,
  QuantityUnit,
  ReferenceImage,
  StylePreset,
  ZoneMaterialMapping,
} from "@/types";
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

export interface MaterialFilter {
  q?: string;
  materialType?: MaterialType;
  stockStatus?: MaterialStockStatus;
}

export interface CreateMaterialStorageInput {
  name: string;
  materialType: MaterialType;
  colorPalette: PaletteColor[];
  finish: MaterialFinish;
  textureNotes: string;
  quantityOnHand: number;
  unit: QuantityUnit;
  stockStatus: MaterialStockStatus;
  file: {
    bytes: Uint8Array;
    originalFilename: string;
    mimeType: AllowedImageMimeType;
    extension: string;
  };
  thumbnail?: {
    bytes: Uint8Array;
    mimeType: AllowedImageMimeType;
    extension: string;
  };
  ownerId?: string;
}

export interface UpdateMaterialStorageInput {
  name?: string;
  materialType?: MaterialType;
  colorPalette?: PaletteColor[];
  finish?: MaterialFinish;
  textureNotes?: string;
  quantityOnHand?: number;
  unit?: QuantityUnit;
  stockStatus?: MaterialStockStatus;
}

export interface CreateProjectStorageInput {
  id?: Id;
  title: string;
  blueprintId: Id;
  references: ProjectReference[];
  zoneMaterials: ZoneMaterialMapping[];
  stylePreset: StylePreset;
  measurements?: Record<Id, number>;
  notes: string;
  ownerId?: string;
}

export interface UpdateProjectStorageInput {
  title?: string;
  blueprintId?: Id;
  references?: ProjectReference[];
  zoneMaterials?: ZoneMaterialMapping[];
  stylePreset?: StylePreset;
  measurements?: Record<Id, number>;
  notes?: string;
}

export interface DraftAssetInput {
  bytes: Uint8Array;
  mimeType: string;
  extension: ".svg" | ".png" | ".webp" | ".jpg";
}

export interface CreateDraftStorageInput {
  projectId: Id;
  selectedReferenceIds: Id[];
  zoneMaterials: ZoneMaterialMapping[];
  stylePreset: StylePreset;
  compiledPrompt: string;
  engineId: string;
  status?: DraftStatus;
  curationStatus?: DraftCurationStatus;
  notes: string;
  hero?: DraftAssetInput;
  turnaroundFrames?: Array<DraftAssetInput & { angleId: Id }>;
}

export interface UpdateDraftStorageInput {
  curationStatus?: DraftCurationStatus;
  notes?: string;
}

export interface StoredBlob {
  /** Relative storage key (e.g. "references/<uuid>-stem.webp" or "materials/<uuid>-stem.webp"). */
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
  putMaterialImage(input: {
    bytes: Uint8Array;
    safeFilename: string;
    mimeType: AllowedImageMimeType;
  }): Promise<StoredBlob>;
  getMaterialImage(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null>;
  putDraftImage(input: {
    bytes: Uint8Array;
    safeFilename: string;
    mimeType: string;
  }): Promise<StoredBlob>;
  getDraftImage(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null>;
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

  listMaterials(filter?: MaterialFilter): Promise<MaterialSwatch[]>;
  getMaterial(id: Id): Promise<MaterialSwatch | null>;
  createMaterial(input: CreateMaterialStorageInput): Promise<MaterialSwatch>;
  updateMaterial(id: Id, patch: UpdateMaterialStorageInput): Promise<MaterialSwatch | null>;
  deleteMaterial(id: Id): Promise<boolean>;
  readMaterialFile(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null>;

  listProjects(blueprintId?: Id): Promise<DesignProject[]>;
  getProject(id: Id): Promise<DesignProject | null>;
  createProject(input: CreateProjectStorageInput): Promise<DesignProject>;
  updateProject(id: Id, patch: UpdateProjectStorageInput): Promise<DesignProject | null>;
  deleteProject(id: Id): Promise<boolean>;

  listDrafts(projectId?: Id): Promise<DesignDraft[]>;
  getDraft(id: Id): Promise<DesignDraft | null>;
  createDraft(input: CreateDraftStorageInput): Promise<DesignDraft>;
  updateDraft(id: Id, patch: UpdateDraftStorageInput): Promise<DesignDraft | null>;
  deleteDraft(id: Id): Promise<boolean>;
  readDraftFile(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null>;

  close(): void;
}
