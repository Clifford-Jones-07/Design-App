import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createSqliteStorageAdapter } from "@/lib/storage/sqlite-adapter";

const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const tempDirs: string[] = [];

function makeTempDir() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "mtd-ref-storage-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("SQLite reference storage adapter", () => {
  it("seeds sample references once and persists CRUD + disk blobs across adapter restarts", async () => {
    const dir = makeTempDir();
    const dbPath = path.join(dir, "studio.sqlite");
    const uploadsDir = path.join(dir, "uploads");

    const store1 = createSqliteStorageAdapter({ dbPath, uploadsDir });
    const initial = await store1.listReferences();
    expect(initial.length).toBe(3);
    expect(initial.every((r) => r.isSample === true)).toBe(true);

    // Create an uploaded reference
    const created = await store1.createReference({
      title: "Canvas Field Hat",
      category: "headwear",
      tags: ["wide-brim", "canvas"],
      silhouetteNotes: "Steep brim angle with 4 stitch rows.",
      pins: [],
      file: {
        bytes: TINY_PNG,
        originalFilename: "My Field Hat.png",
        mimeType: "image/png",
        extension: ".png",
      },
    });
    expect(created.imageUrl).toMatch(/^\/api\/references\/file\/[a-f0-9-]{36}-my-field-hat\.png$/);
    expect(created.isSample).toBeUndefined();

    const storedFilename = created.imageUrl.split("/").pop()!;
    const blob = await store1.readReferenceFile(storedFilename);
    expect(blob).not.toBeNull();
    expect(blob?.mimeType).toBe("image/png");
    expect(blob?.bytes.byteLength).toBe(TINY_PNG.byteLength);

    // Update metadata and add a pin
    const updated = await store1.updateReference(created.id, {
      title: "Canvas Field Hat v2",
      tags: ["wide-brim", "topstitched"],
      pins: [{ id: "pin-1", x: 0.6, y: 0.7, note: "Match this brim slope", zoneId: "brim" }],
    });
    expect(updated?.title).toBe("Canvas Field Hat v2");
    expect(updated?.pins).toHaveLength(1);

    // Filter by category and search query
    const apparelOnly = await store1.listReferences({ category: "apparel" });
    expect(apparelOnly.every((r) => r.category === "apparel")).toBe(true);
    expect(apparelOnly.length).toBe(1);

    const searchPin = await store1.listReferences({ q: "brim slope" });
    expect(searchPin.some((r) => r.id === created.id)).toBe(true);

    store1.close();

    // Reopen fresh adapter against the same DB — verifies persistence across reloads
    const store2 = createSqliteStorageAdapter({ dbPath, uploadsDir });
    const reloaded = await store2.getReference(created.id);
    expect(reloaded?.title).toBe("Canvas Field Hat v2");
    expect(reloaded?.pins[0]?.zoneId).toBe("brim");

    // Delete uploaded reference and verify its disk file is cleaned up
    const deleted = await store2.deleteReference(created.id);
    expect(deleted).toBe(true);
    expect(await store2.getReference(created.id)).toBeNull();
    expect(await store2.readReferenceFile(storedFilename)).toBeNull();

    // Delete a sample and verify reopening does NOT re-seed it
    const sampleId = initial[0].id;
    await store2.deleteReference(sampleId);
    store2.close();

    const store3 = createSqliteStorageAdapter({ dbPath, uploadsDir });
    const remaining = await store3.listReferences();
    expect(remaining.some((r) => r.id === sampleId)).toBe(false);
    expect(remaining.length).toBe(2);
    store3.close();
  });
});
