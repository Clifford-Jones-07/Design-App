import { LiveDraftEngine, readLiveProviderConfig } from "./live-provider";
import { MockDraftEngine } from "./mock-provider";
import { DraftEngineError, type DraftEngine } from "./provider";

export type RequestedEngineMode = "auto" | "mock" | "live";

export interface ActiveEngineInfo {
  id: string;
  label: string;
  isLive: boolean;
  hasLiveKey: boolean;
  model?: string;
}

/**
 * Resolves the active server-side DraftEngine.
 * Uses LiveDraftEngine (Gemini multimodal image generation) when a server-side
 * GEMINI_API_KEY / MTD_AI_API_KEY is configured and MTD_DRAFT_ENGINE !== "mock";
 * otherwise defaults cleanly to MockDraftEngine.
 */
export function resolveDraftEngine(requestedMode?: RequestedEngineMode): DraftEngine {
  const envMode = (process.env.MTD_DRAFT_ENGINE || "auto").toLowerCase().trim();
  const mode: RequestedEngineMode =
    requestedMode ?? (envMode === "mock" || envMode === "live" ? envMode : "auto");

  if (mode === "mock") {
    return new MockDraftEngine();
  }

  const liveConfig = readLiveProviderConfig();
  if (mode === "live") {
    if (!liveConfig) {
      throw new DraftEngineError(
        "Live Gemini provider requested, but no GEMINI_API_KEY or MTD_AI_API_KEY is set in .env.local.",
        { code: "CONFIG_ERROR", retryable: false, statusCode: 503 },
      );
    }
    return new LiveDraftEngine(liveConfig);
  }

  // "auto": use Live Gemini image generation when configured, otherwise Mock Preview.
  return liveConfig ? new LiveDraftEngine(liveConfig) : new MockDraftEngine();
}

/**
 * Safe client-facing summary of the active server engine (never exposes keys).
 */
export function describeActiveDraftEngine(): ActiveEngineInfo {
  const liveConfig = readLiveProviderConfig();
  const envMode = (process.env.MTD_DRAFT_ENGINE || "auto").toLowerCase().trim();

  if (envMode !== "mock" && liveConfig) {
    return {
      id: `gemini:${liveConfig.model}`,
      label: `Gemini Live (${liveConfig.model})`,
      isLive: true,
      hasLiveKey: true,
      model: liveConfig.model,
    };
  }

  return {
    id: "mock-composite",
    label: "Mock Preview Engine",
    isLive: false,
    hasLiveKey: Boolean(liveConfig),
    model: liveConfig?.model,
  };
}

export * from "./attachment-loader";
export * from "./live-provider";
export * from "./mock-provider";
export * from "./prompt-compiler";
export * from "./provider";
