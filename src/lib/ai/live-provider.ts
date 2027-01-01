import type { CompiledDraftRequest } from "./prompt-compiler";
import { DraftEngineError, type DraftEngine, type DraftGenerationOptions, type DraftGenerationResult } from "./provider";

export interface LiveProviderConfig {
  apiKey: string;
  model: string;
  endpoint?: string;
}

/**
 * Reads live provider credentials strictly from server-side environment variables
 * (loaded from `.env.local` by Next.js — never exposed to client bundles).
 */
export function readLiveProviderConfig(): LiveProviderConfig | null {
  if (typeof window !== "undefined") {
    throw new Error("LiveDraftEngine config must never be read in client code.");
  }

  const apiKey = (process.env.MTD_AI_API_KEY || process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;

  return {
    apiKey,
    model: (process.env.MTD_AI_MODEL || "gemini-2.5-flash-image").trim(),
    endpoint: process.env.MTD_AI_ENDPOINT?.trim() || undefined,
  };
}

/**
 * Server-side Live Provider Adapter skeleton (Phase 6).
 *
 * Isolates all credential handling and remote API serialization behind the
 * provider-agnostic `DraftEngine` contract. When wiring a live image model
 * (e.g., `@google/genai` Imagen / Gemini multimodal image generation):
 *   1. Read bytes for each `request.attachments[]` via `StorageAdapter` (or public sample path).
 *   2. Submit multimodal parts (labeled reference images + swatch photos + `request.prompt`)
 *      passing `options?.signal` for abort/timeout support.
 *   3. Return PNG/WebP bytes in `DraftGenerationResult` (`hero` + optional `turnaroundFrames`).
 */
export class LiveDraftEngine implements DraftEngine {
  readonly id = "live-provider";
  readonly label = "Live AI Provider";
  readonly isLive = true;

  private readonly config: LiveProviderConfig;

  constructor(config: LiveProviderConfig) {
    this.config = config;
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
        "Live AI provider key is missing. Set MTD_AI_API_KEY (or GEMINI_API_KEY) in .env.local, or set MTD_DRAFT_ENGINE=mock.",
        { code: "CONFIG_ERROR", retryable: false, statusCode: 503 },
      );
    }

    // Skeleton boundary: live remote model calls will be plugged in here using
    // `this.config.apiKey`, `this.config.model`, `request.prompt`, and `request.attachments`.
    throw new DraftEngineError(
      `Live provider adapter (${this.config.model}) is a configured skeleton — remote image generation is not enabled yet. Set MTD_DRAFT_ENGINE=mock in .env.local to use the Mock Preview Engine (compiled prompt template v${request.templateVersion}, ${request.attachments.length} attachment(s)).`,
      { code: "NOT_IMPLEMENTED", retryable: false, statusCode: 501 },
    );
  }
}
