import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { and, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { SAMPLE_MATERIALS } from "@/data/materials";
import { SAMPLE_REFERENCES } from "@/data/sample-references";
import { sanitizeFilenameStem } from "@/lib/validators/reference";
import {
  DEFAULT_STYLE_PRESET,
  type DesignDraft,
  type DesignProject,
  type DraftCurationStatus,
  type DraftStatus,
  type Id,
  type MaterialFinish,
  type MaterialStockStatus,
  type MaterialSwatch,
  type MaterialType,
  type PaletteColor,
  type PinAnnotation,
  type ProductCategory,
  type ProjectReference,
  type QuantityUnit,
  type ReferenceImage,
  type StylePreset,
  type TurnaroundFrame,
  type ZoneMaterialMapping,
} from "@/types";
import { LocalDiskBlobStore } from "./local-blob-store";
import {
  designDraftsTable,
  designProjectsTable,
  materialSwatchesTable,
  referenceImagesTable,
  storageMetaTable,
  type DesignDraftRow,
  type DesignProjectRow,
  type MaterialSwatchRow,
  type ReferenceImageRow,
} from "./schema";
import type {
  BlobStore,
  CreateDraftStorageInput,
  CreateMaterialStorageInput,
  CreateProjectStorageInput,
  CreateReferenceStorageInput,
  MaterialFilter,
  ReferenceFilter,
  StorageAdapter,
  UpdateDraftStorageInput,
  UpdateMaterialStorageInput,
  UpdateProjectStorageInput,
  UpdateReferenceStorageInput,
} from "./types";

const REFERENCES_SEED_META_KEY = "references_seeded_v1";
const MATERIALS_SEED_META_KEY = "materials_seeded_v1";

const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS reference_images (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL DEFAULT 'local-studio',
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  image_url TEXT NOT NULL,
  storage_key TEXT,
  original_filename TEXT,
  mime_type TEXT,
  file_size_bytes INTEGER,
  silhouette_notes TEXT NOT NULL DEFAULT '',
  pins_json TEXT NOT NULL DEFAULT '[]',
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reference_images_category ON reference_images(category);
CREATE INDEX IF NOT EXISTS idx_reference_images_created_at ON reference_images(created_at DESC);

CREATE TABLE IF NOT EXISTS material_swatches (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL DEFAULT 'local-studio',
  name TEXT NOT NULL,
  material_type TEXT NOT NULL,
  color_palette_json TEXT NOT NULL DEFAULT '[]',
  finish TEXT NOT NULL DEFAULT 'matte',
  texture_notes TEXT NOT NULL DEFAULT '',
  quantity_on_hand REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'yd',
  stock_status TEXT NOT NULL DEFAULT 'in-stock',
  photo_url TEXT NOT NULL,
  thumbnail_url TEXT,
  photo_storage_key TEXT,
  thumbnail_storage_key TEXT,
  original_filename TEXT,
  mime_type TEXT,
  file_size_bytes INTEGER,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_material_swatches_type ON material_swatches(material_type);
CREATE INDEX IF NOT EXISTS idx_material_swatches_created_at ON material_swatches(created_at DESC);

CREATE TABLE IF NOT EXISTS design_projects (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL DEFAULT 'local-studio',
  title TEXT NOT NULL,
  blueprint_id TEXT NOT NULL,
  references_json TEXT NOT NULL DEFAULT '[]',
  zone_materials_json TEXT NOT NULL DEFAULT '[]',
  style_preset_json TEXT NOT NULL,
  measurements_json TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_design_projects_blueprint ON design_projects(blueprint_id);
CREATE INDEX IF NOT EXISTS idx_design_projects_updated_at ON design_projects(updated_at DESC);

CREATE TABLE IF NOT EXISTS design_drafts (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  selected_reference_ids_json TEXT NOT NULL DEFAULT '[]',
  zone_materials_json TEXT NOT NULL DEFAULT '[]',
  style_preset_json TEXT NOT NULL,
  compiled_prompt TEXT NOT NULL,
  output_image_url TEXT,
  output_storage_key TEXT,
  turnaround_frames_json TEXT NOT NULL DEFAULT '[]',
  frame_storage_keys_json TEXT NOT NULL DEFAULT '[]',
  engine_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'complete',
  curation_status TEXT NOT NULL DEFAULT 'draft',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_design_drafts_project ON design_drafts(project_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_design_drafts_created_at ON design_drafts(created_at DESC);

CREATE TABLE IF NOT EXISTS storage_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

function parseJsonArray<T>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function rowToReference(row: ReferenceImageRow): ReferenceImage {
  return {
    id: row.id,
    title: row.title,
    category: row.category as ProductCategory,
    tags: parseJsonArray<string>(row.tagsJson),
    imageUrl: row.imageUrl,
    silhouetteNotes: row.silhouetteNotes,
    pins: parseJsonArray<PinAnnotation>(row.pinsJson),
    isSample: row.isSample === 1 ? true : undefined,
    originalFilename: row.originalFilename ?? undefined,
    mimeType: row.mimeType ?? undefined,
    fileSizeBytes: row.fileSizeBytes ?? undefined,
    ownerId: row.ownerId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToMaterial(row: MaterialSwatchRow): MaterialSwatch {
  return {
    id: row.id,
    name: row.name,
    materialType: row.materialType as MaterialType,
    colorPalette: parseJsonArray<PaletteColor>(row.colorPaletteJson),
    finish: row.finish as MaterialFinish,
    textureNotes: row.textureNotes,
    quantityOnHand: row.quantityOnHand,
    unit: row.unit as QuantityUnit,
    stockStatus: row.stockStatus as MaterialStockStatus,
    photoUrl: row.photoUrl,
    thumbnailUrl: row.thumbnailUrl ?? undefined,
    isSample: row.isSample === 1 ? true : undefined,
    originalFilename: row.originalFilename ?? undefined,
    mimeType: row.mimeType ?? undefined,
    fileSizeBytes: row.fileSizeBytes ?? undefined,
    ownerId: row.ownerId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function parseJsonObject<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? ({ ...fallback, ...parsed } as T) : fallback;
  } catch {
    return fallback;
  }
}

function rowToProject(row: DesignProjectRow): DesignProject {
  let measurements: Record<string, number> | undefined;
  if (row.measurementsJson) {
    try {
      const parsed = JSON.parse(row.measurementsJson);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        measurements = parsed as Record<string, number>;
      }
    } catch {
      measurements = undefined;
    }
  }
  return {
    id: row.id,
    ownerId: row.ownerId,
    title: row.title,
    blueprintId: row.blueprintId,
    references: parseJsonArray<ProjectReference>(row.referencesJson),
    zoneMaterials: parseJsonArray<ZoneMaterialMapping>(row.zoneMaterialsJson),
    stylePreset: parseJsonObject<StylePreset>(row.stylePresetJson, DEFAULT_STYLE_PRESET),
    measurements,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToDraft(row: DesignDraftRow): DesignDraft {
  return {
    id: row.id,
    projectId: row.projectId,
    version: row.version,
    selectedReferenceIds: parseJsonArray<Id>(row.selectedReferenceIdsJson),
    zoneMaterials: parseJsonArray<ZoneMaterialMapping>(row.zoneMaterialsJson),
    stylePreset: parseJsonObject<StylePreset>(row.stylePresetJson, DEFAULT_STYLE_PRESET),
    compiledPrompt: row.compiledPrompt,
    outputImageUrl: row.outputImageUrl ?? null,
    turnaroundFrames: parseJsonArray<TurnaroundFrame>(row.turnaroundFramesJson),
    engineId: row.engineId,
    status: row.status as DraftStatus,
    curationStatus: (row.curationStatus as DraftCurationStatus) || "draft",
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

function toSqlParams(params: unknown[]): SQLInputValue[] {
  return params.map((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value === "boolean") return value ? 1 : 0;
    if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") return value;
    if (value instanceof Uint8Array) return value;
    return String(value);
  });
}

export interface SqliteStorageOptions {
  /** SQLite file path or ":memory:" for isolated tests. */
  dbPath: string;
  /** Directory where uploaded image blobs are stored. */
  uploadsDir: string;
  /** Optional custom BlobStore override. */
  blobStore?: BlobStore;
  /** Seed starter sample records once when the DB is brand new (default true). */
  seedSamples?: boolean;
}

export function createSqliteStorageAdapter(options: SqliteStorageOptions): StorageAdapter {
  const { dbPath, uploadsDir, seedSamples = true } = options;

  if (dbPath !== ":memory:") {
    mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const sqlite = new DatabaseSync(dbPath);
  if (dbPath !== ":memory:") {
    sqlite.exec("PRAGMA journal_mode = WAL;");
    sqlite.exec("PRAGMA busy_timeout = 5000;");
  }
  sqlite.exec(BOOTSTRAP_SQL);

  // Idempotent column migration for existing Phase 6 databases
  const draftCols = sqlite.prepare("PRAGMA table_info(design_drafts)").all() as Array<{ name?: string }>;
  if (!draftCols.some((c) => c.name === "curation_status")) {
    sqlite.exec("ALTER TABLE design_drafts ADD COLUMN curation_status TEXT NOT NULL DEFAULT 'draft';");
  }

  const db = drizzle(async (sql, params, method) => {
    const stmt = sqlite.prepare(sql);
    const bound = toSqlParams(params);
    if (method === "run") {
      stmt.run(...bound);
      return { rows: [] };
    }
    stmt.setReturnArrays(true);
    if (method === "get") {
      const row = stmt.get(...bound) as unknown as unknown[] | undefined;
      return { rows: row as unknown[] };
    }
    const rows = stmt.all(...bound) as unknown as unknown[][];
    return { rows };
  });

  const blobStore: BlobStore = options.blobStore ?? new LocalDiskBlobStore(uploadsDir);

  let refSeedPromise: Promise<void> | null = null;
  async function ensureReferencesSeeded(): Promise<void> {
    if (!seedSamples) return;
    if (!refSeedPromise) {
      refSeedPromise = (async () => {
        const existing = await db
          .select()
          .from(storageMetaTable)
          .where(eq(storageMetaTable.key, REFERENCES_SEED_META_KEY))
          .get();
        if (existing) return;

        for (const sample of SAMPLE_REFERENCES) {
          await db
            .insert(referenceImagesTable)
            .values({
              id: sample.id,
              ownerId: sample.ownerId ?? "local-studio",
              title: sample.title,
              category: sample.category,
              tagsJson: JSON.stringify(sample.tags),
              imageUrl: sample.imageUrl,
              storageKey: null,
              originalFilename: sample.originalFilename ?? null,
              mimeType: sample.mimeType ?? null,
              fileSizeBytes: sample.fileSizeBytes ?? null,
              silhouetteNotes: sample.silhouetteNotes,
              pinsJson: JSON.stringify(sample.pins),
              isSample: 1,
              createdAt: sample.createdAt,
              updatedAt: sample.updatedAt,
            })
            .onConflictDoNothing()
            .run();
        }

        await db
          .insert(storageMetaTable)
          .values({ key: REFERENCES_SEED_META_KEY, value: new Date().toISOString() })
          .onConflictDoNothing()
          .run();
      })();
    }
    await refSeedPromise;
  }

  let matSeedPromise: Promise<void> | null = null;
  async function ensureMaterialsSeeded(): Promise<void> {
    if (!seedSamples) return;
    if (!matSeedPromise) {
      matSeedPromise = (async () => {
        const existing = await db
          .select()
          .from(storageMetaTable)
          .where(eq(storageMetaTable.key, MATERIALS_SEED_META_KEY))
          .get();
        if (existing) return;

        for (const sample of SAMPLE_MATERIALS) {
          await db
            .insert(materialSwatchesTable)
            .values({
              id: sample.id,
              ownerId: sample.ownerId ?? "local-studio",
              name: sample.name,
              materialType: sample.materialType,
              colorPaletteJson: JSON.stringify(sample.colorPalette),
              finish: sample.finish,
              textureNotes: sample.textureNotes,
              quantityOnHand: sample.quantityOnHand,
              unit: sample.unit,
              stockStatus: sample.stockStatus,
              photoUrl: sample.photoUrl,
              thumbnailUrl: sample.thumbnailUrl ?? null,
              photoStorageKey: null,
              thumbnailStorageKey: null,
              originalFilename: sample.originalFilename ?? null,
              mimeType: sample.mimeType ?? null,
              fileSizeBytes: sample.fileSizeBytes ?? null,
              isSample: 1,
              createdAt: sample.createdAt,
              updatedAt: sample.updatedAt,
            })
            .onConflictDoNothing()
            .run();
        }

        await db
          .insert(storageMetaTable)
          .values({ key: MATERIALS_SEED_META_KEY, value: new Date().toISOString() })
          .onConflictDoNothing()
          .run();
      })();
    }
    await matSeedPromise;
  }

  return {
    async listReferences(filter?: ReferenceFilter): Promise<ReferenceImage[]> {
      await ensureReferencesSeeded();

      const rows = filter?.category
        ? await db
            .select()
            .from(referenceImagesTable)
            .where(eq(referenceImagesTable.category, filter.category))
            .orderBy(desc(referenceImagesTable.createdAt))
            .all()
        : await db.select().from(referenceImagesTable).orderBy(desc(referenceImagesTable.createdAt)).all();

      const records = rows.map(rowToReference);
      const q = filter?.q?.trim().toLowerCase();
      if (!q) return records;

      return records.filter((item) => {
        if (item.title.toLowerCase().includes(q)) return true;
        if (item.silhouetteNotes.toLowerCase().includes(q)) return true;
        if (item.tags.some((t) => t.toLowerCase().includes(q))) return true;
        if (item.pins.some((p) => p.note.toLowerCase().includes(q))) return true;
        return false;
      });
    },

    async getReference(id: Id): Promise<ReferenceImage | null> {
      await ensureReferencesSeeded();
      const row = await db.select().from(referenceImagesTable).where(eq(referenceImagesTable.id, id)).get();
      return row ? rowToReference(row) : null;
    },

    async createReference(input: CreateReferenceStorageInput): Promise<ReferenceImage> {
      await ensureReferencesSeeded();

      const id = randomUUID();
      const now = new Date().toISOString();
      const stem = sanitizeFilenameStem(input.file.originalFilename);
      const safeFilename = `${id}-${stem}${input.file.extension}`;

      const stored = await blobStore.putReferenceImage({
        bytes: input.file.bytes,
        safeFilename,
        mimeType: input.file.mimeType,
      });

      const row = {
        id,
        ownerId: input.ownerId ?? "local-studio",
        title: input.title,
        category: input.category,
        tagsJson: JSON.stringify(input.tags),
        imageUrl: stored.publicUrl,
        storageKey: stored.storageKey,
        originalFilename: input.file.originalFilename,
        mimeType: input.file.mimeType,
        fileSizeBytes: stored.sizeBytes,
        silhouetteNotes: input.silhouetteNotes,
        pinsJson: JSON.stringify(input.pins),
        isSample: 0,
        createdAt: now,
        updatedAt: now,
      };

      try {
        await db.insert(referenceImagesTable).values(row).run();
      } catch (err) {
        await blobStore.delete(stored.storageKey);
        throw err;
      }

      return rowToReference(row);
    },

    async updateReference(id: Id, patch: UpdateReferenceStorageInput): Promise<ReferenceImage | null> {
      await ensureReferencesSeeded();
      const existing = await db.select().from(referenceImagesTable).where(eq(referenceImagesTable.id, id)).get();
      if (!existing) return null;

      const updatedAt = new Date().toISOString();
      const next = {
        title: patch.title ?? existing.title,
        category: patch.category ?? existing.category,
        tagsJson: patch.tags !== undefined ? JSON.stringify(patch.tags) : existing.tagsJson,
        silhouetteNotes: patch.silhouetteNotes ?? existing.silhouetteNotes,
        pinsJson: patch.pins !== undefined ? JSON.stringify(patch.pins) : existing.pinsJson,
        updatedAt,
      };

      await db.update(referenceImagesTable).set(next).where(eq(referenceImagesTable.id, id)).run();

      return rowToReference({ ...existing, ...next });
    },

    async deleteReference(id: Id): Promise<boolean> {
      await ensureReferencesSeeded();
      const existing = await db.select().from(referenceImagesTable).where(eq(referenceImagesTable.id, id)).get();
      if (!existing) return false;

      await db.delete(referenceImagesTable).where(eq(referenceImagesTable.id, id)).run();
      if (existing.storageKey) {
        await blobStore.delete(existing.storageKey);
      }
      return true;
    },

    async readReferenceFile(safeFilename: string) {
      return blobStore.getReferenceImage(safeFilename);
    },

    async listMaterials(filter?: MaterialFilter): Promise<MaterialSwatch[]> {
      await ensureMaterialsSeeded();

      const conditions = [];
      if (filter?.materialType) {
        conditions.push(eq(materialSwatchesTable.materialType, filter.materialType));
      }
      if (filter?.stockStatus) {
        conditions.push(eq(materialSwatchesTable.stockStatus, filter.stockStatus));
      }

      const rows =
        conditions.length > 0
          ? await db
              .select()
              .from(materialSwatchesTable)
              .where(conditions.length === 1 ? conditions[0] : and(...conditions))
              .orderBy(desc(materialSwatchesTable.createdAt))
              .all()
          : await db.select().from(materialSwatchesTable).orderBy(desc(materialSwatchesTable.createdAt)).all();

      const records = rows.map(rowToMaterial);
      const q = filter?.q?.trim().toLowerCase();
      if (!q) return records;

      return records.filter((item) => {
        if (item.name.toLowerCase().includes(q)) return true;
        if (item.textureNotes.toLowerCase().includes(q)) return true;
        if (item.materialType.toLowerCase().includes(q)) return true;
        if (item.finish.toLowerCase().includes(q)) return true;
        if (item.colorPalette.some((c) => c.hex.toLowerCase().includes(q) || c.name?.toLowerCase().includes(q))) {
          return true;
        }
        return false;
      });
    },

    async getMaterial(id: Id): Promise<MaterialSwatch | null> {
      await ensureMaterialsSeeded();
      const row = await db.select().from(materialSwatchesTable).where(eq(materialSwatchesTable.id, id)).get();
      return row ? rowToMaterial(row) : null;
    },

    async createMaterial(input: CreateMaterialStorageInput): Promise<MaterialSwatch> {
      await ensureMaterialsSeeded();

      const id = randomUUID();
      const now = new Date().toISOString();
      const stem = sanitizeFilenameStem(input.file.originalFilename).slice(0, 40) || "material";
      const safeFilename = `${id}-${stem}${input.file.extension}`;

      const storedPhoto = await blobStore.putMaterialImage({
        bytes: input.file.bytes,
        safeFilename,
        mimeType: input.file.mimeType,
      });

      let storedThumb: { storageKey: string; publicUrl: string } | null = null;
      if (input.thumbnail) {
        const thumbFilename = `${id}-${stem}-thumb${input.thumbnail.extension}`;
        try {
          storedThumb = await blobStore.putMaterialImage({
            bytes: input.thumbnail.bytes,
            safeFilename: thumbFilename,
            mimeType: input.thumbnail.mimeType,
          });
        } catch (err) {
          await blobStore.delete(storedPhoto.storageKey);
          throw err;
        }
      }

      const row = {
        id,
        ownerId: input.ownerId ?? "local-studio",
        name: input.name,
        materialType: input.materialType,
        colorPaletteJson: JSON.stringify(input.colorPalette),
        finish: input.finish,
        textureNotes: input.textureNotes,
        quantityOnHand: input.quantityOnHand,
        unit: input.unit,
        stockStatus: input.stockStatus,
        photoUrl: storedPhoto.publicUrl,
        thumbnailUrl: storedThumb?.publicUrl ?? storedPhoto.publicUrl,
        photoStorageKey: storedPhoto.storageKey,
        thumbnailStorageKey: storedThumb?.storageKey ?? null,
        originalFilename: input.file.originalFilename,
        mimeType: input.file.mimeType,
        fileSizeBytes: storedPhoto.sizeBytes,
        isSample: 0,
        createdAt: now,
        updatedAt: now,
      };

      try {
        await db.insert(materialSwatchesTable).values(row).run();
      } catch (err) {
        await blobStore.delete(storedPhoto.storageKey);
        if (storedThumb) await blobStore.delete(storedThumb.storageKey);
        throw err;
      }

      return rowToMaterial(row);
    },

    async updateMaterial(id: Id, patch: UpdateMaterialStorageInput): Promise<MaterialSwatch | null> {
      await ensureMaterialsSeeded();
      const existing = await db.select().from(materialSwatchesTable).where(eq(materialSwatchesTable.id, id)).get();
      if (!existing) return null;

      const updatedAt = new Date().toISOString();
      const next = {
        name: patch.name ?? existing.name,
        materialType: patch.materialType ?? existing.materialType,
        colorPaletteJson:
          patch.colorPalette !== undefined ? JSON.stringify(patch.colorPalette) : existing.colorPaletteJson,
        finish: patch.finish ?? existing.finish,
        textureNotes: patch.textureNotes ?? existing.textureNotes,
        quantityOnHand: patch.quantityOnHand ?? existing.quantityOnHand,
        unit: patch.unit ?? existing.unit,
        stockStatus: patch.stockStatus ?? existing.stockStatus,
        updatedAt,
      };

      await db.update(materialSwatchesTable).set(next).where(eq(materialSwatchesTable.id, id)).run();

      return rowToMaterial({ ...existing, ...next });
    },

    async deleteMaterial(id: Id): Promise<boolean> {
      await ensureMaterialsSeeded();
      const existing = await db.select().from(materialSwatchesTable).where(eq(materialSwatchesTable.id, id)).get();
      if (!existing) return false;

      await db.delete(materialSwatchesTable).where(eq(materialSwatchesTable.id, id)).run();
      if (existing.photoStorageKey) {
        await blobStore.delete(existing.photoStorageKey);
      }
      if (existing.thumbnailStorageKey) {
        await blobStore.delete(existing.thumbnailStorageKey);
      }
      return true;
    },

    async readMaterialFile(safeFilename: string) {
      return blobStore.getMaterialImage(safeFilename);
    },

    async listProjects(blueprintId?: Id): Promise<DesignProject[]> {
      const rows = blueprintId
        ? await db
            .select()
            .from(designProjectsTable)
            .where(eq(designProjectsTable.blueprintId, blueprintId))
            .orderBy(desc(designProjectsTable.updatedAt))
            .all()
        : await db.select().from(designProjectsTable).orderBy(desc(designProjectsTable.updatedAt)).all();
      return rows.map(rowToProject);
    },

    async getProject(id: Id): Promise<DesignProject | null> {
      const row = await db.select().from(designProjectsTable).where(eq(designProjectsTable.id, id)).get();
      return row ? rowToProject(row) : null;
    },

    async createProject(input: CreateProjectStorageInput): Promise<DesignProject> {
      const id = input.id ?? randomUUID();
      const now = new Date().toISOString();
      const row = {
        id,
        ownerId: input.ownerId ?? "local-studio",
        title: input.title,
        blueprintId: input.blueprintId,
        referencesJson: JSON.stringify(input.references),
        zoneMaterialsJson: JSON.stringify(input.zoneMaterials),
        stylePresetJson: JSON.stringify(input.stylePreset),
        measurementsJson: input.measurements ? JSON.stringify(input.measurements) : null,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      };
      await db.insert(designProjectsTable).values(row).run();
      return rowToProject(row);
    },

    async updateProject(id: Id, patch: UpdateProjectStorageInput): Promise<DesignProject | null> {
      const existing = await db.select().from(designProjectsTable).where(eq(designProjectsTable.id, id)).get();
      if (!existing) return null;

      const updatedAt = new Date().toISOString();
      const next = {
        title: patch.title ?? existing.title,
        blueprintId: patch.blueprintId ?? existing.blueprintId,
        referencesJson: patch.references !== undefined ? JSON.stringify(patch.references) : existing.referencesJson,
        zoneMaterialsJson:
          patch.zoneMaterials !== undefined ? JSON.stringify(patch.zoneMaterials) : existing.zoneMaterialsJson,
        stylePresetJson:
          patch.stylePreset !== undefined ? JSON.stringify(patch.stylePreset) : existing.stylePresetJson,
        measurementsJson:
          patch.measurements !== undefined ? JSON.stringify(patch.measurements) : existing.measurementsJson,
        notes: patch.notes ?? existing.notes,
        updatedAt,
      };

      await db.update(designProjectsTable).set(next).where(eq(designProjectsTable.id, id)).run();
      return rowToProject({ ...existing, ...next });
    },

    async deleteProject(id: Id): Promise<boolean> {
      const existing = await db.select().from(designProjectsTable).where(eq(designProjectsTable.id, id)).get();
      if (!existing) return false;
      await db.delete(designProjectsTable).where(eq(designProjectsTable.id, id)).run();
      return true;
    },

    async listDrafts(projectId?: Id): Promise<DesignDraft[]> {
      const rows = projectId
        ? await db
            .select()
            .from(designDraftsTable)
            .where(eq(designDraftsTable.projectId, projectId))
            .orderBy(desc(designDraftsTable.version), desc(designDraftsTable.createdAt))
            .all()
        : await db
            .select()
            .from(designDraftsTable)
            .orderBy(desc(designDraftsTable.createdAt), desc(designDraftsTable.version))
            .all();
      return rows.map(rowToDraft);
    },

    async getDraft(id: Id): Promise<DesignDraft | null> {
      const row = await db.select().from(designDraftsTable).where(eq(designDraftsTable.id, id)).get();
      return row ? rowToDraft(row) : null;
    },

    async createDraft(input: CreateDraftStorageInput): Promise<DesignDraft> {
      const id = randomUUID();
      const now = new Date().toISOString();

      // Compute next incremented version number per project (v1, v2, ...)
      const latest = await db
        .select()
        .from(designDraftsTable)
        .where(eq(designDraftsTable.projectId, input.projectId))
        .orderBy(desc(designDraftsTable.version))
        .get();
      const version = (latest?.version ?? 0) + 1;

      const writtenKeys: string[] = [];
      let outputImageUrl: string | null = null;
      let outputStorageKey: string | null = null;
      const storedFrames: TurnaroundFrame[] = [];
      const frameStorageKeys: string[] = [];

      try {
        if (input.turnaroundFrames && input.turnaroundFrames.length > 0) {
          for (const frame of input.turnaroundFrames) {
            const safeAngle = sanitizeFilenameStem(frame.angleId).slice(0, 24) || "angle";
            const safeFilename = `${id}-v${version}-${safeAngle}${frame.extension}`;
            const blob = await blobStore.putDraftImage({
              bytes: frame.bytes,
              safeFilename,
              mimeType: frame.mimeType,
            });
            writtenKeys.push(blob.storageKey);
            frameStorageKeys.push(blob.storageKey);
            storedFrames.push({ angleId: frame.angleId, imageUrl: blob.publicUrl });
          }
          outputImageUrl = storedFrames[0]?.imageUrl ?? null;
          outputStorageKey = frameStorageKeys[0] ?? null;
        } else if (input.hero) {
          const safeFilename = `${id}-v${version}-hero${input.hero.extension}`;
          const blob = await blobStore.putDraftImage({
            bytes: input.hero.bytes,
            safeFilename,
            mimeType: input.hero.mimeType,
          });
          writtenKeys.push(blob.storageKey);
          outputImageUrl = blob.publicUrl;
          outputStorageKey = blob.storageKey;
        }

        const row = {
          id,
          projectId: input.projectId,
          version,
          selectedReferenceIdsJson: JSON.stringify(input.selectedReferenceIds),
          zoneMaterialsJson: JSON.stringify(input.zoneMaterials),
          stylePresetJson: JSON.stringify(input.stylePreset),
          compiledPrompt: input.compiledPrompt,
          outputImageUrl,
          outputStorageKey,
          turnaroundFramesJson: JSON.stringify(storedFrames),
          frameStorageKeysJson: JSON.stringify(frameStorageKeys),
          engineId: input.engineId,
          status: input.status ?? "complete",
          curationStatus: input.curationStatus ?? "draft",
          notes: input.notes,
          createdAt: now,
        };

        await db.insert(designDraftsTable).values(row).run();
        return rowToDraft(row);
      } catch (err) {
        for (const key of writtenKeys) {
          await blobStore.delete(key);
        }
        throw err;
      }
    },

    async updateDraft(id: Id, patch: UpdateDraftStorageInput): Promise<DesignDraft | null> {
      const existing = await db.select().from(designDraftsTable).where(eq(designDraftsTable.id, id)).get();
      if (!existing) return null;

      const next = {
        curationStatus: patch.curationStatus ?? existing.curationStatus,
        notes: patch.notes ?? existing.notes,
      };

      await db.update(designDraftsTable).set(next).where(eq(designDraftsTable.id, id)).run();
      return rowToDraft({ ...existing, ...next });
    },

    async deleteDraft(id: Id): Promise<boolean> {
      const existing = await db.select().from(designDraftsTable).where(eq(designDraftsTable.id, id)).get();
      if (!existing) return false;
      await db.delete(designDraftsTable).where(eq(designDraftsTable.id, id)).run();

      const keys = new Set<string>(parseJsonArray<string>(existing.frameStorageKeysJson));
      if (existing.outputStorageKey) keys.add(existing.outputStorageKey);
      for (const key of keys) {
        await blobStore.delete(key);
      }
      return true;
    },

    async readDraftFile(safeFilename: string) {
      return blobStore.getDraftImage(safeFilename);
    },

    close() {
      sqlite.close();
    },
  };
}
