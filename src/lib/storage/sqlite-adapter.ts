import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { SAMPLE_REFERENCES } from "@/data/sample-references";
import { sanitizeFilenameStem } from "@/lib/validators/reference";
import type { Id, PinAnnotation, ProductCategory, ReferenceImage } from "@/types";
import { LocalDiskBlobStore } from "./local-blob-store";
import { referenceImagesTable, storageMetaTable, type ReferenceImageRow } from "./schema";
import type {
  BlobStore,
  CreateReferenceStorageInput,
  ReferenceFilter,
  StorageAdapter,
  UpdateReferenceStorageInput,
} from "./types";

const SEED_META_KEY = "references_seeded_v1";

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
  /** Seed starter sample references once when the DB is brand new (default true). */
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

  let seedPromise: Promise<void> | null = null;
  async function ensureSeeded(): Promise<void> {
    if (!seedSamples) return;
    if (!seedPromise) {
      seedPromise = (async () => {
        const existing = await db
          .select()
          .from(storageMetaTable)
          .where(eq(storageMetaTable.key, SEED_META_KEY))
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
          .values({ key: SEED_META_KEY, value: new Date().toISOString() })
          .onConflictDoNothing()
          .run();
      })();
    }
    await seedPromise;
  }

  return {
    async listReferences(filter?: ReferenceFilter): Promise<ReferenceImage[]> {
      await ensureSeeded();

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
      await ensureSeeded();
      const row = await db.select().from(referenceImagesTable).where(eq(referenceImagesTable.id, id)).get();
      return row ? rowToReference(row) : null;
    },

    async createReference(input: CreateReferenceStorageInput): Promise<ReferenceImage> {
      await ensureSeeded();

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
      await ensureSeeded();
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
      await ensureSeeded();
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

    close() {
      sqlite.close();
    },
  };
}
