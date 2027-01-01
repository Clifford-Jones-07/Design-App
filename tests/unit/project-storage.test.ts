import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createSqliteStorageAdapter } from "@/lib/storage/sqlite-adapter";
import { DEFAULT_STYLE_PRESET } from "@/types";

const tempDirs: string[] = [];

function makeTempDir() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "mtd-proj-storage-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("SQLite design project storage adapter", () => {
  it("persists references, zone assignments, draft settings, and maker notes across restarts", async () => {
    const dir = makeTempDir();
    const dbPath = path.join(dir, "studio.sqlite");
    const uploadsDir = path.join(dir, "uploads");

    const store1 = createSqliteStorageAdapter({ dbPath, uploadsDir });
    const created = await store1.createProject({
      title: "Autumn Field Bucket",
      blueprintId: "bucket-hat",
      references: [
        { referenceId: "sample-ref-wide-brim-bucket", role: "silhouette", isPrimary: true, pins: [] },
      ],
      zoneMaterials: [
        { zoneId: "crown", materialId: "sample-mat-terracotta-canvas" },
        { zoneId: "side-panel", materialId: "sample-mat-indigo-denim" },
        { zoneId: "brim", materialId: "sample-mat-terracotta-canvas", notes: "6 rows concentric stitching" },
      ],
      stylePreset: {
        ...DEFAULT_STYLE_PRESET,
        renderMode: "sketch",
        viewAngleMode: "turnaround",
        creativeFreedom: "subtle",
      },
      notes: "Contrast topstitching around brim edge, relaxed unstructured crown.",
    });

    const updated = await store1.updateProject(created.id, {
      title: "Autumn Field Bucket v2",
      zoneMaterials: [
        { zoneId: "crown", materialId: "sample-mat-indigo-denim" },
        { zoneId: "side-panel", materialId: "sample-mat-indigo-denim" },
        { zoneId: "brim", materialId: "sample-mat-terracotta-canvas" },
      ],
    });
    expect(updated?.title).toBe("Autumn Field Bucket v2");
    expect(updated?.zoneMaterials[0].materialId).toBe("sample-mat-indigo-denim");
    store1.close();

    // Reopen to confirm persistence across reloads
    const store2 = createSqliteStorageAdapter({ dbPath, uploadsDir });
    const list = await store2.listProjects("bucket-hat");
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("Autumn Field Bucket v2");
    expect(list[0].stylePreset.renderMode).toBe("sketch");
    expect(list[0].stylePreset.viewAngleMode).toBe("turnaround");
    expect(list[0].notes).toContain("Contrast topstitching");

    expect(await store2.deleteProject(created.id)).toBe(true);
    expect(await store2.getProject(created.id)).toBeNull();
    store2.close();
  });
});
