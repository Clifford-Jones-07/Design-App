import path from "node:path";
import { createSqliteStorageAdapter } from "./sqlite-adapter";
import type { StorageAdapter } from "./types";

const globalForStorage = globalThis as unknown as {
  __mtdStorageAdapter?: StorageAdapter;
};

/**
 * Returns the app's active StorageAdapter singleton.
 * Cached on globalThis so Next.js dev HMR doesn't leak open SQLite handles.
 */
export function getStorage(): StorageAdapter {
  if (!globalForStorage.__mtdStorageAdapter) {
    const dataDir = process.env.MTD_DATA_DIR
      ? path.resolve(process.env.MTD_DATA_DIR)
      : path.join(process.cwd(), "data");
    globalForStorage.__mtdStorageAdapter = createSqliteStorageAdapter({
      dbPath: path.join(dataDir, "studio.sqlite"),
      uploadsDir: path.join(dataDir, "uploads"),
    });
  }
  return globalForStorage.__mtdStorageAdapter;
}

export { createSqliteStorageAdapter } from "./sqlite-adapter";
export { LocalDiskBlobStore, SAFE_DRAFT_FILENAME_REGEX } from "./local-blob-store";
export type {
  BlobStore,
  CreateDraftStorageInput,
  CreateMaterialStorageInput,
  CreateProjectStorageInput,
  CreateReferenceStorageInput,
  DraftAssetInput,
  MaterialFilter,
  ReferenceFilter,
  StorageAdapter,
  StoredBlob,
  UpdateDraftStorageInput,
  UpdateMaterialStorageInput,
  UpdateProjectStorageInput,
  UpdateReferenceStorageInput,
} from "./types";
