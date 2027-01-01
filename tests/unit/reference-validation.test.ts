import { describe, expect, it } from "vitest";
import {
  createReferenceMetaSchema,
  detectImageMimeFromBytes,
  MAX_REFERENCE_IMAGE_BYTES,
  normalizeTags,
  SAFE_STORED_FILENAME_REGEX,
  sanitizeFilenameStem,
  titleFromFilename,
  updateReferenceMetaSchema,
  validateImageFileMeta,
} from "@/lib/validators/reference";

const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

const TINY_JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);

describe("reference validation", () => {
  it("validates allowed image MIME types and rejects unsupported or oversized files", () => {
    expect(validateImageFileMeta({ name: "hat.png", type: "image/png", size: 2048 })).toEqual({
      ok: true,
      mimeType: "image/png",
      extension: ".png",
    });

    expect(validateImageFileMeta({ name: "hat.JPG", type: "", size: 1024 })).toEqual({
      ok: true,
      mimeType: "image/jpeg",
      extension: ".jpg",
    });

    const tooBig = validateImageFileMeta({
      name: "huge.jpg",
      type: "image/jpeg",
      size: MAX_REFERENCE_IMAGE_BYTES + 1,
    });
    expect(tooBig.ok).toBe(false);

    const wrongType = validateImageFileMeta({ name: "script.svg", type: "image/svg+xml", size: 512 });
    expect(wrongType.ok).toBe(false);

    const empty = validateImageFileMeta({ name: "empty.png", type: "image/png", size: 0 });
    expect(empty.ok).toBe(false);
  });

  it("detects real image magic bytes and rejects spoofed buffers", () => {
    expect(detectImageMimeFromBytes(TINY_PNG)).toBe("image/png");
    expect(detectImageMimeFromBytes(TINY_JPEG)).toBe("image/jpeg");
    expect(detectImageMimeFromBytes(new TextEncoder().encode("<html>not an image</html>"))).toBeNull();
  });

  it("sanitizes filenames safely and blocks traversal in stored filename regex", () => {
    expect(sanitizeFilenameStem("../../etc/passwd.png")).toBe("passwd");
    expect(sanitizeFilenameStem("Wide Brim Hat (Final)!.WEBP")).toBe("wide-brim-hat-final");
    expect(sanitizeFilenameStem("   .png")).toBe("reference");
    expect(titleFromFilename("wide_brim-bucket_01.jpg")).toBe("Wide brim bucket 01");

    expect(
      SAFE_STORED_FILENAME_REGEX.test("123e4567-e89b-12d3-a456-426614174000-wide-brim.png"),
    ).toBe(true);
    expect(SAFE_STORED_FILENAME_REGEX.test("../evil.png")).toBe(false);
    expect(SAFE_STORED_FILENAME_REGEX.test("123e4567-e89b-12d3-a456-426614174000-a.svg")).toBe(false);
  });

  it("normalizes tags and validates create/update metadata schemas", () => {
    expect(normalizeTags("Wide Brim, patchwork, WIDE-BRIM,  minimalist! ")).toEqual([
      "wide-brim",
      "patchwork",
      "minimalist",
    ]);

    const parsed = createReferenceMetaSchema.safeParse({
      title: "  Bucket Hat Inspiration ",
      category: "headwear",
      tags: "wide-brim, Topstitched",
      silhouetteNotes: "Deep crown, 3in brim.",
      pins: [{ id: "p1", x: 0.5, y: 0.7, note: "Match brim slope", zoneId: "brim" }],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.title).toBe("Bucket Hat Inspiration");
      expect(parsed.data.tags).toEqual(["wide-brim", "topstitched"]);
    }

    expect(updateReferenceMetaSchema.safeParse({}).success).toBe(false);
    expect(updateReferenceMetaSchema.safeParse({ title: "Renamed" }).success).toBe(true);
  });
});
