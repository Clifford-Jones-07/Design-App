import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { SAFE_STORED_FILENAME_REGEX } from "@/lib/validators/reference";
import type { BlobStore, StoredBlob } from "./types";

const EXTENSION_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
};

/**
 * Local-disk implementation of BlobStore.
 * Files are written under `<uploadsDir>/references/<safeFilename>` and served
 * through `/api/references/file/<safeFilename>` so uploads work identically in
 * `next dev`, `next start`, and tests without mutating `public/`.
 */
export class LocalDiskBlobStore implements BlobStore {
  private readonly referencesDir: string;

  constructor(uploadsDir: string) {
    this.referencesDir = path.resolve(uploadsDir, "references");
  }

  private resolveSafeReferencePath(safeFilename: string): string | null {
    if (!SAFE_STORED_FILENAME_REGEX.test(safeFilename)) return null;
    const target = path.resolve(this.referencesDir, safeFilename);
    // Double-check containment inside referencesDir.
    const rel = path.relative(this.referencesDir, target);
    if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
    return target;
  }

  async putReferenceImage({
    bytes,
    safeFilename,
  }: {
    bytes: Uint8Array;
    safeFilename: string;
  }): Promise<StoredBlob> {
    const target = this.resolveSafeReferencePath(safeFilename);
    if (!target) {
      throw new Error(`Refusing to write unsafe filename: "${safeFilename}"`);
    }
    await mkdir(this.referencesDir, { recursive: true });
    await writeFile(target, bytes);
    return {
      storageKey: `references/${safeFilename}`,
      publicUrl: `/api/references/file/${safeFilename}`,
      sizeBytes: bytes.byteLength,
    };
  }

  async getReferenceImage(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
    const target = this.resolveSafeReferencePath(safeFilename);
    if (!target) return null;
    try {
      const buf = await readFile(target);
      const ext = path.extname(safeFilename).toLowerCase();
      return {
        bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
        mimeType: EXTENSION_MIME[ext] ?? "application/octet-stream",
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  async delete(storageKey: string): Promise<void> {
    if (!storageKey.startsWith("references/")) return;
    const filename = storageKey.slice("references/".length);
    const target = this.resolveSafeReferencePath(filename);
    if (!target) return;
    try {
      await unlink(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }
}
