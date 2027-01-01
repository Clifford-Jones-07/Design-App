import { GoogleGenAI, type Interactions } from "@google/genai";
import { loadDraftAttachments, type AttachmentLoader, type LoadedImageAttachment } from "./attachment-loader";
import type { CompiledDraftRequest } from "./prompt-compiler";
import {
  DraftEngineError,
  type DraftEngine,
  type DraftGenerationOptions,
  type DraftGenerationResult,
  type GeneratedAngleAsset,
  type GeneratedDraftAsset,
} from "./provider";

export const DEFAULT_GEMINI_IMAGE_MODEL = "gemini-nano-banana-2.1" as const;

export type GeminiAspectRatio = "1:1" | "3:2" | "4:3" | "3:4" | "4:5" | "16:9";
export type GeminiImageSize = "1K" | "2K" | "4K" | "8K";

export interface LiveProviderConfig {
  apiKey: string;
  model: string;
  aspectRatio: GeminiAspectRatio;
  imageSize: GeminiImageSize;
  apiVersion?: "v1" | "v1beta";
}

const VALID_ASPECT_RATIOS = new Set<string>(["1:1", "3:2", "4:3", "3:4", "4:5", "16:9"]);
const VALID_IMAGE_SIZES = new Set<string>(["1K", "2K", "4K", "8K"]);

/**
 * Reads live Gemini provider credentials strictly from server-side environment
 * variables (`.env.local` — never exposed to client bundles).
 */
export function readLiveProviderConfig(): LiveProviderConfig | null {
  if (typeof window !== "undefined") {
    throw new Error("LiveDraftEngine config must never be read in client code.");
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.MTD_AI_API_KEY || "").trim();
  if (!apiKey) return null;

  const rawModel = (process.env.MTD_AI_MODEL || DEFAULT_GEMINI_IMAGE_MODEL).trim();
  const model = rawModel || DEFAULT_GEMINI_IMAGE_MODEL;

  const rawRatio = (process.env.MTD_AI_ASPECT_RATIO || "4:3").trim();
  const aspectRatio: GeminiAspectRatio = VALID_ASPECT_RATIOS.has(rawRatio)
    ? (rawRatio as GeminiAspectRatio)
    : "4:3";

  const rawSize = (process.env.MTD_AI_IMAGE_SIZE || "1K").trim().toUpperCase();
  const imageSize: GeminiImageSize = VALID_IMAGE_SIZES.has(rawSize)
    ? (rawSize as GeminiImageSize)
    : "1K";

  // Nano Banana 3's lossless PNG & 8K options require v1beta; other Nano Banana models work on default v1.
  const needsBeta = model === "gemini-nano-banana-3" || imageSize === "8K";

  return {
    apiKey,
    model,
    aspectRatio,
    imageSize,
    apiVersion: needsBeta ? "v1beta" : undefined,
  };
}

/** Minimal interface for the Interactions create surface (enables clean unit-test mocking). */
export interface GeminiInteractionsClient {
  interactions: {
    create(
      params: Interactions.InteractionCreateParams.CreateModelInteractionParamsNonStreaming,
      options?: { timeout_ms?: number; fetchOptions?: { signal?: AbortSignal } },
    ): Promise<{
      id?: string;
      output_image?: { data?: string | null; mime_type?: string | null } | null;
      output_text?: string | null;
      steps?: Array<{
        type?: string;
        content?: Array<{ type?: string; data?: string | null; mime_type?: string | null }>;
      }>;
    }>;
  };
}

export interface LiveDraftEngineDeps {
  createClient?: (config: LiveProviderConfig) => GeminiInteractionsClient;
  loadAttachments?: AttachmentLoader;
}

function defaultCreateClient(config: LiveProviderConfig): GeminiInteractionsClient {
  const ai = new GoogleGenAI({
    apiKey: config.apiKey,
    ...(config.apiVersion ? { apiVersion: config.apiVersion } : {}),
  });
  return ai as unknown as GeminiInteractionsClient;
}

function mimeToAssetMeta(mimeType: string | null | undefined): {
  mimeType: GeneratedDraftAsset["mimeType"];
  extension: GeneratedDraftAsset["extension"];
} {
  const lower = (mimeType || "").toLowerCase();
  if (lower.includes("jpeg") || lower.includes("jpg")) {
    return { mimeType: "image/jpeg", extension: ".jpg" };
  }
  if (lower.includes("webp")) {
    return { mimeType: "image/webp", extension: ".webp" };
  }
  return { mimeType: "image/png", extension: ".png" };
}

function extractGeneratedImage(
  interaction: Awaited<ReturnType<GeminiInteractionsClient["interactions"]["create"]>>,
): GeneratedDraftAsset | null {
  if (interaction.output_image?.data) {
    const meta = mimeToAssetMeta(interaction.output_image.mime_type);
    return {
      bytes: new Uint8Array(Buffer.from(interaction.output_image.data, "base64")),
      ...meta,
    };
  }

  for (const step of interaction.steps ?? []) {
    if (step.type !== "model_output") continue;
    for (const part of step.content ?? []) {
      if (part.type === "image" && part.data) {
        const meta = mimeToAssetMeta(part.mime_type);
        return {
          bytes: new Uint8Array(Buffer.from(part.data, "base64")),
          ...meta,
        };
      }
    }
  }

  return null;
}

function buildMultimodalHeroInput(
  request: CompiledDraftRequest,
  loaded: LoadedImageAttachment[],
  heroAngle: { id: string; label: string; azimuthDeg: number; elevationDeg: number },
): Interactions.Content[] {
  const parts: Interactions.Content[] = [
    {
      type: "text",
      text: [
        `You are a precision craft & product visualization renderer.`,
        `Generate ONE cohesive image of the finished ${request.blueprint.name} crafted using the exact material swatches assigned to each zone, following the silhouette and construction cues from the reference image(s).`,
        `Do NOT output a collage, moodboard, split-screen, text labels, or swatch boxes — render ONLY the finished physical ${request.blueprint.name} staged cleanly as specified.`,
      ].join(" "),
    },
  ];

  for (const item of loaded) {
    const { attachment, base64Data, mimeType } = item;
    if (attachment.kind === "reference") {
      const roleNote = attachment.role ? ` (${attachment.role})` : "";
      const tier = attachment.isPrimary ? "PRIMARY HERO REFERENCE" : "SECONDARY REFERENCE";
      parts.push({
        type: "text",
        text: `[${attachment.slot}] ${tier}${roleNote}: "${attachment.label}"${
          base64Data ? " — visual reference attached next:" : " — (text silhouette notes provided in prompt below)."
        }`,
      });
    } else {
      const zones = attachment.zoneIds?.join(", ") ?? "assigned zone";
      const hex = attachment.hexPalette?.length ? ` [${attachment.hexPalette.join(", ")}]` : "";
      parts.push({
        type: "text",
        text: `[${attachment.slot}] MATERIAL SWATCH for zone(s) [${zones}]: "${attachment.label}"${hex}${
          base64Data ? " — material photo attached next:" : " — (reproduce exact color/finish/weave from spec below)."
        }`,
      });
    }

    if (base64Data && mimeType) {
      parts.push({
        type: "image",
        data: base64Data,
        mime_type: mimeType,
      });
    }
  }

  parts.push({
    type: "text",
    text: [
      `CAMERA ANGLE FOR THIS IMAGE: ${heroAngle.label} (${heroAngle.azimuthDeg}° azimuth, ${heroAngle.elevationDeg}° elevation).`,
      ``,
      request.prompt,
    ].join("\n"),
  });

  return parts;
}

function buildFollowUpAnglePrompt(
  request: CompiledDraftRequest,
  angle: { id: string; label: string; azimuthDeg: number; elevationDeg: number },
): string {
  return [
    `Now render the exact same finished ${request.blueprint.name} from the ${angle.label} camera angle (${angle.azimuthDeg}° azimuth, ${angle.elevationDeg}° elevation).`,
    `Preserve every zone's exact material, hex colorway, weave/texture scale, stitch lines, silhouette proportions, backdrop, and lighting identically from the previous view.`,
    `Do not add text labels, watermarks, or extra details.`,
  ].join(" ");
}

function classifyProviderError(err: unknown, model: string): DraftEngineError {
  if (err instanceof DraftEngineError) return err;

  const message = err instanceof Error ? err.message : String(err);
  const status =
    typeof err === "object" && err !== null && "status" in err && typeof (err as { status?: unknown }).status === "number"
      ? (err as { status: number }).status
      : undefined;

  if (status === 401 || status === 403 || /api key|unauthorized|permission denied/i.test(message)) {
    return new DraftEngineError(
      `Gemini API authentication failed for model "${model}". Check GEMINI_API_KEY in .env.local.`,
      { code: "CONFIG_ERROR", retryable: false, statusCode: 401, cause: err },
    );
  }

  if (status === 429 || /rate limit|quota|resource_exhausted/i.test(message)) {
    return new DraftEngineError(
      `Gemini API rate limit or quota reached for "${model}". Try again shortly or switch MTD_DRAFT_ENGINE=mock in .env.local.`,
      { code: "PROVIDER_ERROR", retryable: true, statusCode: 429, cause: err },
    );
  }

  if (status === 503 || status === 500 || status === 504 || /unavailable|overloaded|timeout|econnreset/i.test(message)) {
    return new DraftEngineError(
      `Gemini image service is temporarily busy (${status ?? "transient error"}).`,
      { code: "PROVIDER_ERROR", retryable: true, statusCode: 503, cause: err },
    );
  }

  return new DraftEngineError(
    `Gemini image generation failed (${model}): ${message}`,
    { code: "PROVIDER_ERROR", retryable: false, statusCode: status && status >= 400 && status < 600 ? status : 502, cause: err },
  );
}

/**
 * Live Gemini Multimodal Image-Generation Engine (Interactions API + Nano Banana).
 *
 * Reads reference images and assigned material swatch photos on the server,
 * sends them with the compiled zone-mapping prompt to Gemini image generation,
 * and chains `previous_interaction_id` for consistent multi-angle renders.
 */
export class LiveDraftEngine implements DraftEngine {
  readonly id: string;
  readonly label: string;
  readonly isLive = true;

  private readonly config: LiveProviderConfig;
  private readonly createClient: (config: LiveProviderConfig) => GeminiInteractionsClient;
  private readonly loadAttachments: AttachmentLoader;

  constructor(config: LiveProviderConfig, deps: LiveDraftEngineDeps = {}) {
    this.config = config;
    this.id = `gemini:${config.model}`;
    this.label = `Gemini Live (${config.model})`;
    this.createClient = deps.createClient ?? defaultCreateClient;
    this.loadAttachments = deps.loadAttachments ?? ((attachments) => loadDraftAttachments(attachments));
  }

  async generate(request: CompiledDraftRequest, options?: DraftGenerationOptions): Promise<DraftGenerationResult> {
    if (options?.signal?.aborted) {
      throw new DraftEngineError("Draft generation was cancelled.", {
        code: "ABORTED",
        retryable: false,
        statusCode: 499,
      });
    }

    if (!this.config.apiKey) {
      throw new DraftEngineError(
        "Gemini API key is missing. Set GEMINI_API_KEY in .env.local, or set MTD_DRAFT_ENGINE=mock.",
        { code: "CONFIG_ERROR", retryable: false, statusCode: 503 },
      );
    }

    const client = this.createClient(this.config);
    const loadedAttachments = await this.loadAttachments(request.attachments);
    const angles =
      request.angles.length > 0
        ? request.angles
        : [{ id: "front", label: "Front", azimuthDeg: 0, elevationDeg: 10 }];

    const multiAngle = angles.length > 1;
    const responseFormat: Interactions.ImageResponseFormat = {
      type: "image",
      aspect_ratio: this.config.aspectRatio,
      image_size: this.config.imageSize,
      ...(this.config.apiVersion === "v1beta" ? { mime_type: "image/png" } : {}),
    };

    const requestOptions = {
      timeout_ms: options?.timeoutMs,
      fetchOptions: options?.signal ? { signal: options.signal } : undefined,
    };

    const frames: GeneratedAngleAsset[] = [];

    // 1. Generate Hero (first) angle with all reference & swatch photos attached
    const heroAngle = angles[0];
    const heroInput = buildMultimodalHeroInput(request, loadedAttachments, heroAngle);
    let heroInteractionId: string | undefined;

    try {
      const heroInteraction = await client.interactions.create(
        {
          model: this.config.model,
          input: heroInput,
          response_modalities: ["image"],
          response_format: responseFormat,
          store: multiAngle,
        },
        requestOptions,
      );

      heroInteractionId = heroInteraction.id;
      const heroImage = extractGeneratedImage(heroInteraction);
      if (!heroImage) {
        const textHint = heroInteraction.output_text?.trim();
        throw new DraftEngineError(
          textHint
            ? `Gemini returned text instead of an image: "${textHint.slice(0, 180)}"`
            : "Gemini did not return an image for this prompt. Try adjusting maker notes or fidelity.",
          { code: "PROVIDER_ERROR", retryable: false, statusCode: 502 },
        );
      }

      frames.push({ angleId: heroAngle.id, ...heroImage });
    } catch (err) {
      if (options?.signal?.aborted) {
        throw new DraftEngineError("Draft generation was cancelled.", {
          code: "ABORTED",
          retryable: false,
          statusCode: 499,
          cause: err,
        });
      }
      throw classifyProviderError(err, this.config.model);
    }

    // 2. Generate any additional requested angles chained via previous_interaction_id for visual consistency
    for (let i = 1; i < angles.length; i++) {
      if (options?.signal?.aborted) {
        throw new DraftEngineError("Draft generation was cancelled.", {
          code: "ABORTED",
          retryable: false,
          statusCode: 499,
        });
      }

      const angle = angles[i];
      try {
        const angleInteraction = await client.interactions.create(
          {
            model: this.config.model,
            input: buildFollowUpAnglePrompt(request, angle),
            previous_interaction_id: heroInteractionId,
            response_modalities: ["image"],
            response_format: responseFormat,
            store: true,
          },
          requestOptions,
        );

        const angleImage = extractGeneratedImage(angleInteraction);
        if (angleImage) {
          frames.push({ angleId: angle.id, ...angleImage });
        }
      } catch (err) {
        if (options?.signal?.aborted) {
          throw new DraftEngineError("Draft generation was cancelled.", {
            code: "ABORTED",
            retryable: false,
            statusCode: 499,
            cause: err,
          });
        }
        throw classifyProviderError(err, this.config.model);
      }
    }

    const hero = frames[0];
    return {
      engineId: this.id,
      hero: {
        bytes: hero.bytes,
        mimeType: hero.mimeType,
        extension: hero.extension,
      },
      turnaroundFrames: frames,
    };
  }
}
