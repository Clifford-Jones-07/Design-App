import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { SAFE_STORED_FILENAME_REGEX } from "@/lib/validators/reference";
import type { BlobStore, StoredBlob } from "./types";

export const SAFE_DRAFT_FILENAME_REGEX = /^[a-f0-9-]{36}-[a-z0-9-]{1,48}\.(svg|png|webp|jpg)$/;

const EXTENSION_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

type BlobNamespace = "references" | "materials" | "drafts";

/**
 * Local-disk implementation of BlobStore.
 * Files are written under `<uploadsDir>/<namespace>/<safeFilename>` and served
 * through `/api/<namespace>/file/<safeFilename>` so uploads and generated drafts
 * work identically in `next dev`, `next start`, and tests without mutating `public/`.
 */
export class LocalDiskBlobStore implements BlobStore {
  private readonly dirs: Record<BlobNamespace, string>;

  constructor(uploadsDir: string) {
    this.dirs = {
      references: path.resolve(uploadsDir, "references"),
      materials: path.resolve(uploadsDir, "materials"),
      drafts: path.resolve(uploadsDir, "drafts"),
    };
  }

  private resolveSafePath(namespace: BlobNamespace, safeFilename: string): string | null {
    const pattern = namespace === "drafts" ? SAFE_DRAFT_FILENAME_REGEX : SAFE_STORED_FILENAME_REGEX;
    if (!pattern.test(safeFilename)) return null;
    const baseDir = this.dirs[namespace];
    const target = path.resolve(baseDir, safeFilename);
    const rel = path.relative(baseDir, target);
    if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
    return target;
  }

  private async put(namespace: BlobNamespace, bytes: Uint8Array, safeFilename: string): Promise<StoredBlob> {
    const target = this.resolveSafePath(namespace, safeFilename);
    if (!target) {
      throw new Error(`Refusing to write unsafe filename: "${safeFilename}"`);
    }
    await mkdir(this.dirs[namespace], { recursive: true });
    await writeFile(target, bytes);
    return {
      storageKey: `${namespace}/${safeFilename}`,
      publicUrl: `/api/${namespace}/file/${safeFilename}`,
      sizeBytes: bytes.byteLength,
    };
  }

  private async get(
    namespace: BlobNamespace,
    safeFilename: string,
  ): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
    const target = this.resolveSafePath(namespace, safeFilename);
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

  async putReferenceImage({ bytes, safeFilename }: { bytes: Uint8Array; safeFilename: string }): Promise<StoredBlob> {
    return this.put("references", bytes, safeFilename);
  }

  async getReferenceImage(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
    return this.get("references", safeFilename);
  }

  async putMaterialImage({ bytes, safeFilename }: { bytes: Uint8Array; safeFilename: string }): Promise<StoredBlob> {
    return this.put("materials", bytes, safeFilename);
  }

  async getMaterialImage(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
    return this.get("materials", safeFilename);
  }

  async putDraftImage({ bytes, safeFilename }: { bytes: Uint8Array; safeFilename: string }): Promise<StoredBlob> {
    return this.put("drafts", bytes, safeFilename);
  }

  async getDraftImage(safeFilename: string): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
    return this.get("drafts", safeFilename);
  }

  async delete(storageKey: string): Promise<void> {
    const [namespace, ...rest] = storageKey.split("/");
    if (namespace !== "references" && namespace !== "materials" && namespace !== "drafts") return;
    if (rest.length !== 1) return;
    const target = this.resolveSafePath(namespace, rest[0]);
    if (!target) return;
    try {
      await unlink(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }
}
