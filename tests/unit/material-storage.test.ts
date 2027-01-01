import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createSqliteStorageAdapter } from "@/lib/storage/sqlite-adapter";
import { createMaterialMetaSchema, updateMaterialMetaSchema } from "@/lib/validators/material";

const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const tempDirs: string[] = [];

function makeTempDir() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "mtd-mat-storage-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("material validation & SQLite storage adapter", () => {
  it("validates material metadata schemas", () => {
    const valid = createMaterialMetaSchema.safeParse({
      name: "  Heavy Olive Canvas ",
      materialType: "canvas",
      colorPalette: [{ hex: "#5a6b4c", name: "Moss", weight: 0.65 }],
      finish: "matte",
      textureNotes: "14 oz waxed duck canvas",
      quantityOnHand: "2.5",
      unit: "yd",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.name).toBe("Heavy Olive Canvas");
      expect(valid.data.colorPalette[0].hex).toBe("#5A6B4C");
      expect(valid.data.quantityOnHand).toBe(2.5);
    }

    expect(
      createMaterialMetaSchema.safeParse({
        name: "Bad hex",
        colorPalette: [{ hex: "not-a-hex" }],
      }).success,
    ).toBe(false);

    expect(updateMaterialMetaSchema.safeParse({}).success).toBe(false);
    expect(updateMaterialMetaSchema.safeParse({ stockStatus: "low" }).success).toBe(true);
  });

  it("seeds sample materials once, persists CRUD + thumbnails, filters by type, and cleans up files", async () => {
    const dir = makeTempDir();
    const dbPath = path.join(dir, "studio.sqlite");
    const uploadsDir = path.join(dir, "uploads");

    const store1 = createSqliteStorageAdapter({ dbPath, uploadsDir });
    const initial = await store1.listMaterials();
    expect(initial.length).toBe(3);
    expect(initial.every((m) => m.isSample === true)).toBe(true);

    const created = await store1.createMaterial({
      name: "Japanese Indigo Sashiko",
      materialType: "fabric",
      colorPalette: [
        { hex: "#23395B", name: "Indigo", weight: 0.7 },
        { hex: "#EFE7DA", name: "Linen", weight: 0.3 },
      ],
      finish: "textured",
      textureNotes: "Medium-weight woven sashiko cloth.",
      quantityOnHand: 2.25,
      unit: "yd",
      stockStatus: "in-stock",
      file: {
        bytes: TINY_PNG,
        originalFilename: "Sashiko Swatch.png",
        mimeType: "image/png",
        extension: ".png",
      },
      thumbnail: {
        bytes: TINY_PNG,
        mimeType: "image/png",
        extension: ".png",
      },
    });

    expect(created.photoUrl).toMatch(/^\/api\/materials\/file\/[a-f0-9-]{36}-sashiko-swatch\.png$/);
    expect(created.thumbnailUrl).toMatch(/^\/api\/materials\/file\/[a-f0-9-]{36}-sashiko-swatch-thumb\.png$/);

    const photoFilename = created.photoUrl.split("/").pop()!;
    const thumbFilename = created.thumbnailUrl!.split("/").pop()!;
    expect(await store1.readMaterialFile(photoFilename)).not.toBeNull();
    expect(await store1.readMaterialFile(thumbFilename)).not.toBeNull();

    // Update stock status and quantity
    const updated = await store1.updateMaterial(created.id, {
      quantityOnHand: 0.75,
      stockStatus: "low",
    });
    expect(updated?.quantityOnHand).toBe(0.75);
    expect(updated?.stockStatus).toBe("low");

    // Filter by materialType & search query
    const fabrics = await store1.listMaterials({ materialType: "fabric" });
    expect(fabrics.map((m) => m.id)).toEqual([created.id]);

    const colorSearch = await store1.listMaterials({ q: "#23395b" });
    expect(colorSearch.map((m) => m.id)).toEqual([created.id]);

    store1.close();

    // Reopen fresh adapter to verify persistence across reloads
    const store2 = createSqliteStorageAdapter({ dbPath, uploadsDir });
    const reloaded = await store2.getMaterial(created.id);
    expect(reloaded?.quantityOnHand).toBe(0.75);
    expect(reloaded?.stockStatus).toBe("low");
    expect(reloaded?.colorPalette[0].hex).toBe("#23395B");

    // Delete and confirm both photo and thumbnail files are removed
    expect(await store2.deleteMaterial(created.id)).toBe(true);
    expect(await store2.getMaterial(created.id)).toBeNull();
    expect(await store2.readMaterialFile(photoFilename)).toBeNull();
    expect(await store2.readMaterialFile(thumbFilename)).toBeNull();
    store2.close();
  });
});
