import { z } from "zod";
import { PRODUCT_CATEGORIES, type PinAnnotation, type ProductCategory } from "@/types";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MIME_TO_EXTENSION: Record<AllowedImageMimeType, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/gif": ".gif",
};

const EXTENSION_TO_MIME: Record<string, AllowedImageMimeType> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
};

/** 10 MB per reference image. */
export const MAX_REFERENCE_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_BATCH_UPLOAD_COUNT = 12;
export const MAX_REFERENCE_TAGS = 20;
export const MAX_REFERENCE_PINS = 12;

export const ACCEPTED_IMAGE_INPUT = ALLOWED_IMAGE_MIME_TYPES.join(",");

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Strip path segments and unsafe characters from a filename stem so it can
 * never cause path traversal or shell/FS issues when embedded in a storage key.
 */
export function sanitizeFilenameStem(filename: string): string {
  const base = filename.replace(/\\/g, "/").split("/").pop() ?? "reference";
  const withoutExt = base.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || "reference";
}

/** Turn a filename like "wide_brim_hat_01.jpg" into a readable default title. */
export function titleFromFilename(filename: string): string {
  const base = filename.replace(/\\/g, "/").split("/").pop() ?? "Untitled reference";
  const withoutExt = base.replace(/\.[^.]+$/, "");
  const spaced = withoutExt.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (!spaced) return "Untitled reference";
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).slice(0, 119);
}

/**
 * Normalize tags from either a comma-separated string or string[].
 * Deduplicates case-insensitively and limits count/length.
 */
export function normalizeTags(input: string | string[] | undefined): string[] {
  const rawList = Array.isArray(input) ? input : typeof input === "string" ? input.split(",") : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawList) {
    const tag = item
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    result.push(tag);
    if (result.length >= MAX_REFERENCE_TAGS) break;
  }
  return result;
}

export type ImageFileMetaCheck =
  | { ok: true; mimeType: AllowedImageMimeType; extension: string }
  | { ok: false; error: string };

/** Shared client + server check for file type, extension, and size limits. */
export function validateImageFileMeta(file: { name: string; type: string; size: number }): ImageFileMetaCheck {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: `"${file.name || "File"}" is empty.` };
  }
  if (file.size > MAX_REFERENCE_IMAGE_BYTES) {
    return {
      ok: false,
      error: `"${file.name || "File"}" is ${formatBytes(file.size)} — max size is ${formatBytes(MAX_REFERENCE_IMAGE_BYTES)}.`,
    };
  }

  const normalizedType = file.type.toLowerCase().trim();
  if ((ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedType)) {
    const mimeType = normalizedType as AllowedImageMimeType;
    return { ok: true, mimeType, extension: MIME_TO_EXTENSION[mimeType] };
  }

  // Fallback to extension when OS/browser leaves file.type blank.
  if (!normalizedType) {
    const extMatch = /\.([a-z0-9]+)$/i.exec(file.name.trim());
    const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : "";
    const inferred = EXTENSION_TO_MIME[ext];
    if (inferred) {
      return { ok: true, mimeType: inferred, extension: MIME_TO_EXTENSION[inferred] };
    }
  }

  return {
    ok: false,
    error: `"${file.name || "File"}" must be a JPEG, PNG, WebP, AVIF, or GIF image.`,
  };
}

/**
 * Inspect magic bytes on the server so renamed non-image files cannot bypass
 * MIME validation. Returns the detected MIME type or null if unrecognized.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): AllowedImageMimeType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  // AVIF / ISOBMFF: ....ftyp followed by avif / avis / mif1
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === "avif" || brand === "avis" || brand === "mif1") {
      return "image/avif";
    }
  }

  return null;
}

export const pinAnnotationSchema = z.object({
  id: z.string().min(1).max(64),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  note: z.string().trim().min(1, "Pin note is required").max(160, "Pin note must be 160 characters or fewer"),
  zoneId: z.string().trim().min(1).max(64).optional(),
}) satisfies z.ZodType<PinAnnotation>;

export const productCategorySchema = z.enum(PRODUCT_CATEGORIES) satisfies z.ZodType<ProductCategory>;

export const createReferenceMetaSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120, "Title must be 120 characters or fewer"),
  category: productCategorySchema,
  tags: z
    .union([z.array(z.string()), z.string()])
    .optional()
    .transform((v) => normalizeTags(v)),
  silhouetteNotes: z.string().trim().max(2000, "Notes must be 2,000 characters or fewer").default(""),
  pins: z.array(pinAnnotationSchema).max(MAX_REFERENCE_PINS).default([]),
});

export type CreateReferenceMetaInput = z.infer<typeof createReferenceMetaSchema>;

export const updateReferenceMetaSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(120, "Title must be 120 characters or fewer").optional(),
    category: productCategorySchema.optional(),
    tags: z
      .union([z.array(z.string()), z.string()])
      .transform((v) => normalizeTags(v))
      .optional(),
    silhouetteNotes: z.string().trim().max(2000, "Notes must be 2,000 characters or fewer").optional(),
    pins: z.array(pinAnnotationSchema).max(MAX_REFERENCE_PINS).optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.category !== undefined ||
      data.tags !== undefined ||
      data.silhouetteNotes !== undefined ||
      data.pins !== undefined,
    { message: "Provide at least one field to update." },
  );

export type UpdateReferenceMetaInput = z.infer<typeof updateReferenceMetaSchema>;

/** Strict filename pattern for stored local reference uploads (blocks traversal). */
export const SAFE_STORED_FILENAME_REGEX = /^[a-f0-9-]{36}-[a-z0-9-]{1,48}\.(jpg|png|webp|avif|gif)$/;
