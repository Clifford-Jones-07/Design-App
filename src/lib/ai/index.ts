import { LiveDraftEngine, readLiveProviderConfig } from "./live-provider";
import { MockDraftEngine } from "./mock-provider";
import { DraftEngineError, type DraftEngine } from "./provider";

export type RequestedEngineMode = "auto" | "mock" | "live";

/**
 * Resolves the active server-side DraftEngine.
 * Defaults to MockDraftEngine when no live API key is configured so the full
 * Studio -> Draft persistence loop works locally with zero API failures.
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
        "Live provider requested, but no MTD_AI_API_KEY or GEMINI_API_KEY is set in .env.local.",
        { code: "CONFIG_ERROR", retryable: false, statusCode: 503 },
      );
    }
    return new LiveDraftEngine(liveConfig);
  }

  // "auto": prefer live only when explicitly configured, otherwise mock preview.
  return liveConfig ? new LiveDraftEngine(liveConfig) : new MockDraftEngine();
}

export * from "./live-provider";
export * from "./mock-provider";
export * from "./prompt-compiler";
export * from "./provider";
