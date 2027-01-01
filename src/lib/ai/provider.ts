import type { CompiledDraftRequest } from "./prompt-compiler";

export interface GeneratedDraftAsset {
  bytes: Uint8Array;
  mimeType: "image/svg+xml" | "image/png" | "image/webp" | "image/jpeg";
  extension: ".svg" | ".png" | ".webp" | ".jpg";
}

export interface GeneratedAngleAsset extends GeneratedDraftAsset {
  angleId: string;
}

export interface DraftGenerationResult {
  engineId: string;
  hero: GeneratedDraftAsset;
  turnaroundFrames: GeneratedAngleAsset[];
}

export interface DraftGenerationOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export type DraftEngineErrorCode =
  | "VALIDATION_ERROR"
  | "CONFIG_ERROR"
  | "TIMEOUT"
  | "ABORTED"
  | "PROVIDER_ERROR"
  | "NOT_IMPLEMENTED";

export class DraftEngineError extends Error {
  readonly code: DraftEngineErrorCode;
  readonly retryable: boolean;
  readonly statusCode: number;

  constructor(
    message: string,
    options: { code: DraftEngineErrorCode; retryable?: boolean; statusCode?: number; cause?: unknown },
  ) {
    super(message, { cause: options.cause });
    this.name = "DraftEngineError";
    this.code = options.code;
    this.retryable = options.retryable ?? false;
    this.statusCode = options.statusCode ?? 500;
  }
}

/**
 * Provider-agnostic DraftEngine contract (spec 4.2).
 * Swap between MockDraftEngine and LiveDraftEngine (or future adapters) without
 * touching API routes, storage, or Studio UI.
 */
export interface DraftEngine {
  readonly id: string;
  readonly label: string;
  readonly isLive: boolean;
  generate(request: CompiledDraftRequest, options?: DraftGenerationOptions): Promise<DraftGenerationResult>;
}

export interface ExecuteEngineOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxRetries?: number;
}

/**
 * Wraps any DraftEngine call with per-attempt timeout, AbortSignal propagation,
 * and automatic retry on transient retryable errors.
 */
export async function executeDraftEngine(
  engine: DraftEngine,
  request: CompiledDraftRequest,
  options: ExecuteEngineOptions = {},
): Promise<DraftGenerationResult> {
  const defaultTimeout = engine.isLive ? Math.max(90_000, request.angles.length * 45_000) : 30_000;
  const timeoutMs =
    options.timeoutMs ??
    (Number(process.env.MTD_AI_TIMEOUT_MS) > 0 ? Number(process.env.MTD_AI_TIMEOUT_MS) : defaultTimeout);
  const maxRetries =
    options.maxRetries ??
    (Number.isFinite(Number(process.env.MTD_AI_MAX_RETRIES))
      ? Math.max(0, Math.min(3, Number(process.env.MTD_AI_MAX_RETRIES)))
      : 1);

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new DraftEngineError("Draft generation was cancelled.", {
        code: "ABORTED",
        retryable: false,
        statusCode: 499,
      });
    }

    const controller = new AbortController();
    const onParentAbort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener("abort", onParentAbort, { once: true });

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error("Draft engine timed out"));
    }, timeoutMs);

    try {
      return await engine.generate(request, { signal: controller.signal, timeoutMs });
    } catch (err) {
      lastError = err;
      if (options.signal?.aborted) {
        throw new DraftEngineError("Draft generation was cancelled.", {
          code: "ABORTED",
          retryable: false,
          statusCode: 499,
          cause: err,
        });
      }
      if (timedOut) {
        const timeoutErr = new DraftEngineError(
          `Draft engine "${engine.label}" timed out after ${Math.round(timeoutMs / 1000)}s.`,
          { code: "TIMEOUT", retryable: true, statusCode: 504, cause: err },
        );
        lastError = timeoutErr;
        if (attempt < maxRetries) continue;
        throw timeoutErr;
      }
      if (err instanceof DraftEngineError) {
        if (err.retryable && attempt < maxRetries) continue;
        throw err;
      }
      if (attempt < maxRetries) continue;
      throw new DraftEngineError(
        err instanceof Error ? err.message : "Unexpected draft engine failure.",
        { code: "PROVIDER_ERROR", retryable: false, statusCode: 502, cause: err },
      );
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onParentAbort);
    }
  }

  throw lastError instanceof DraftEngineError
    ? lastError
    : new DraftEngineError("Draft generation failed after retries.", {
        code: "PROVIDER_ERROR",
        retryable: false,
        statusCode: 502,
        cause: lastError,
      });
}
