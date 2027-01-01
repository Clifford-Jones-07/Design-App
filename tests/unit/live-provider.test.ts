import { afterEach, describe, expect, it, vi } from "vitest";
import { getBlueprint } from "@/blueprints/registry";
import { SAMPLE_MATERIALS } from "@/data/materials";
import { SAMPLE_REFERENCES } from "@/data/sample-references";
import {
  compileDraftPrompt,
  DEFAULT_GEMINI_IMAGE_MODEL,
  describeActiveDraftEngine,
  DraftEngineError,
  executeDraftEngine,
  LiveDraftEngine,
  resolveDraftEngine,
  type GeminiInteractionsClient,
  type LoadedImageAttachment,
} from "@/lib/ai";
import { DEFAULT_STYLE_PRESET, type DesignProject } from "@/types";

const FAKE_PNG_B64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString("base64");
const FAKE_PNG_2_B64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]).toString("base64");

const ORIGINAL_ENV = {
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  MTD_AI_API_KEY: process.env.MTD_AI_API_KEY,
  MTD_DRAFT_ENGINE: process.env.MTD_DRAFT_ENGINE,
  MTD_AI_MODEL: process.env.MTD_AI_MODEL,
};

afterEach(() => {
  for (const [k, v] of Object.entries(ORIGINAL_ENV)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe("LiveDraftEngine (Gemini multimodal image generation)", () => {
  const bucketHat = getBlueprint("bucket-hat");
  const canvas = SAMPLE_MATERIALS.find((m) => m.materialType === "canvas")!;
  const denim = SAMPLE_MATERIALS.find((m) => m.materialType === "denim")!;

  const project: DesignProject = {
    id: "proj-live-1",
    ownerId: "local-studio",
    title: "Live Render Bucket Hat",
    blueprintId: "bucket-hat",
    references: [{ referenceId: SAMPLE_REFERENCES[0].id, role: "silhouette", isPrimary: true, pins: [] }],
    zoneMaterials: [
      { zoneId: "crown", materialId: canvas.id },
      { zoneId: "side-panel", materialId: denim.id },
      { zoneId: "brim", materialId: canvas.id },
    ],
    stylePreset: {
      ...DEFAULT_STYLE_PRESET,
      viewAngleMode: "front-side",
    },
    notes: "Heavy topstitching on brim.",
    createdAt: "2026-12-31T18:00:00.000Z",
    updatedAt: "2026-12-31T18:00:00.000Z",
  };

  it("sends interleaved multimodal raster attachments and chains previous_interaction_id for multi-angle frames", async () => {
    const compiled = compileDraftPrompt({
      project,
      blueprint: bucketHat,
      references: SAMPLE_REFERENCES,
      materials: SAMPLE_MATERIALS,
    });

    const calls: Array<Record<string, unknown>> = [];
    const fakeClient: GeminiInteractionsClient = {
      interactions: {
        create: vi.fn(async (params) => {
          calls.push(params as unknown as Record<string, unknown>);
          if (calls.length === 1) {
            return {
              id: "inter-hero-1",
              output_image: { data: FAKE_PNG_B64, mime_type: "image/png" },
            };
          }
          return {
            id: "inter-side-2",
            output_image: { data: FAKE_PNG_2_B64, mime_type: "image/png" },
          };
        }),
      },
    };

    // Simulate 1 raster material photo + 1 skipped SVG starter reference
    const loadAttachments = async (): Promise<LoadedImageAttachment[]> => [
      {
        attachment: compiled.attachments[0],
        base64Data: null,
        mimeType: "image/svg+xml",
        skippedReason: "Non-raster source",
      },
      {
        attachment: compiled.attachments[1],
        base64Data: FAKE_PNG_B64,
        mimeType: "image/png",
      },
    ];

    const engine = new LiveDraftEngine(
      {
        apiKey: "test-key",
        model: DEFAULT_GEMINI_IMAGE_MODEL,
        aspectRatio: "4:3",
        imageSize: "1K",
      },
      {
        createClient: () => fakeClient,
        loadAttachments,
      },
    );

    const result = await executeDraftEngine(engine, compiled, { maxRetries: 0 });
    expect(result.engineId).toBe(`gemini:${DEFAULT_GEMINI_IMAGE_MODEL}`);
    expect(result.hero.mimeType).toBe("image/png");
    expect(result.hero.extension).toBe(".png");
    expect(result.turnaroundFrames).toHaveLength(2);
    expect(result.turnaroundFrames.map((f) => f.angleId)).toEqual(["front", "right"]);

    // Turn 1: multimodal input array includes raster image part (and skips SVG binary part) + compiled prompt
    expect(calls).toHaveLength(2);
    const turn1Input = calls[0].input as Array<{ type: string; data?: string; text?: string }>;
    const imageParts = turn1Input.filter((p) => p.type === "image");
    expect(imageParts).toHaveLength(1);
    expect(imageParts[0].data).toBe(FAKE_PNG_B64);
    expect(calls[0].store).toBe(true);

    // Turn 2: chains previous_interaction_id from Turn 1 for angle consistency
    expect(calls[1].previous_interaction_id).toBe("inter-hero-1");
    expect(String(calls[1].input)).toContain("Right Side");
  });

  it("retries transient 429 rate-limit errors and surfaces clean 401 auth config errors", async () => {
    const compiled = compileDraftPrompt({
      project: { ...project, stylePreset: { ...DEFAULT_STYLE_PRESET, viewAngleMode: "single-hero" } },
      blueprint: bucketHat,
      references: SAMPLE_REFERENCES,
      materials: SAMPLE_MATERIALS,
    });

    let attempts = 0;
    const flakyClient: GeminiInteractionsClient = {
      interactions: {
        create: vi.fn(async () => {
          attempts += 1;
          if (attempts === 1) {
            throw Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 429 });
          }
          return {
            id: "inter-ok",
            output_image: { data: FAKE_PNG_B64, mime_type: "image/jpeg" },
          };
        }),
      },
    };

    const retryEngine = new LiveDraftEngine(
      { apiKey: "test-key", model: DEFAULT_GEMINI_IMAGE_MODEL, aspectRatio: "4:3", imageSize: "1K" },
      { createClient: () => flakyClient, loadAttachments: async () => [] },
    );
    const recovered = await executeDraftEngine(retryEngine, compiled, { maxRetries: 1 });
    expect(attempts).toBe(2);
    expect(recovered.hero.mimeType).toBe("image/jpeg");
    expect(recovered.hero.extension).toBe(".jpg");

    const authClient: GeminiInteractionsClient = {
      interactions: {
        create: vi.fn(async () => {
          throw Object.assign(new Error("API key not valid"), { status: 401 });
        }),
      },
    };
    const authEngine = new LiveDraftEngine(
      { apiKey: "bad-key", model: DEFAULT_GEMINI_IMAGE_MODEL, aspectRatio: "4:3", imageSize: "1K" },
      { createClient: () => authClient, loadAttachments: async () => [] },
    );
    await expect(executeDraftEngine(authEngine, compiled, { maxRetries: 1 })).rejects.toMatchObject({
      name: DraftEngineError.name,
      code: "CONFIG_ERROR",
      retryable: false,
      statusCode: 401,
    });
  });

  it("selects Gemini Live automatically when GEMINI_API_KEY is set and falls back to Mock when unset", () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.MTD_AI_API_KEY;
    delete process.env.MTD_DRAFT_ENGINE;

    expect(describeActiveDraftEngine().isLive).toBe(false);
    expect(resolveDraftEngine().id).toBe("mock-composite");

    process.env.GEMINI_API_KEY = "AIza-test-key";
    expect(describeActiveDraftEngine()).toMatchObject({
      isLive: true,
      hasLiveKey: true,
      model: DEFAULT_GEMINI_IMAGE_MODEL,
    });
    expect(resolveDraftEngine().isLive).toBe(true);
    expect(resolveDraftEngine("mock").id).toBe("mock-composite");
  });
});
