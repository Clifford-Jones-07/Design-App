import { readFile } from "node:fs/promises";
import path from "node:path";
import { getStorage, type StorageAdapter } from "@/lib/storage";
import type { MultimodalImageAttachment } from "./prompt-compiler";

const GEMINI_RASTER_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

const EXT_TO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

export interface LoadedImageAttachment {
  attachment: MultimodalImageAttachment;
  /** Base64-encoded raster bytes when the source is a Gemini-supported raster image. */
  base64Data: string | null;
  mimeType: string | null;
  /** Explains why binary data was omitted (e.g. bundled SVG starter illustration). */
  skippedReason?: string;
}

export type AttachmentLoader = (
  attachments: MultimodalImageAttachment[],
) => Promise<LoadedImageAttachment[]>;

/**
 * Loads raw image bytes for each compiled multimodal attachment from either the
 * local StorageAdapter (`/api/references/file/...`, `/api/materials/file/...`)
 * or `public/sample-assets/...`, encoding supported raster images to base64.
 *
 * Bundled `.svg` starter illustrations are gracefully omitted from binary image
 * parts (Gemini image inputs require raster PNG/JPEG/WebP/GIF) while remaining
 * described in text so starter samples still generate cleanly without 400 errors.
 */
export async function loadDraftAttachments(
  attachments: MultimodalImageAttachment[],
  storage: StorageAdapter = getStorage(),
  publicDir: string = path.join(process.cwd(), "public"),
): Promise<LoadedImageAttachment[]> {
  const results: LoadedImageAttachment[] = [];

  // Nano Banana supports up to 14 reference images per request; cap safely.
  const capped = attachments.slice(0, 14);

  for (const attachment of capped) {
    const loaded = await readSingleAttachment(attachment.url, storage, publicDir);
    if (!loaded) {
      results.push({
        attachment,
        base64Data: null,
        mimeType: null,
        skippedReason: "Image file could not be read from local storage.",
      });
      continue;
    }

    if (!GEMINI_RASTER_MIME_TYPES.has(loaded.mimeType)) {
      results.push({
        attachment,
        base64Data: null,
        mimeType: loaded.mimeType,
        skippedReason: `Non-raster source (${loaded.mimeType}); described via text and hex palette.`,
      });
      continue;
    }

    results.push({
      attachment,
      base64Data: Buffer.from(loaded.bytes).toString("base64"),
      mimeType: loaded.mimeType,
    });
  }

  return results;
}

async function readSingleAttachment(
  url: string,
  storage: StorageAdapter,
  publicDir: string,
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  if (url.startsWith("/api/references/file/")) {
    const filename = url.slice("/api/references/file/".length);
    return storage.readReferenceFile(filename);
  }

  if (url.startsWith("/api/materials/file/")) {
    const filename = url.slice("/api/materials/file/".length);
    return storage.readMaterialFile(filename);
  }

  if (url.startsWith("/sample-assets/")) {
    const resolvedPublic = path.resolve(publicDir);
    const target = path.resolve(resolvedPublic, url.slice(1));
    const rel = path.relative(resolvedPublic, target);
    if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
    try {
      const buf = await readFile(target);
      const ext = path.extname(target).toLowerCase();
      return {
        bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
        mimeType: EXT_TO_MIME[ext] ?? "application/octet-stream",
      };
    } catch {
      return null;
    }
  }

  return null;
}
