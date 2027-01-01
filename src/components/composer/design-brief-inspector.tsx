"use client";

import { AlertTriangle, Check, CheckCircle2, Code2, Copy, FileText, Info } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import type { CompiledDesignBrief } from "@/lib/composer";
import { cn } from "@/lib/utils/cn";

export interface DesignBriefInspectorProps {
  brief: CompiledDesignBrief;
}

/**
 * Live Compiled Design Brief Inspector: displays real-time compatibility
 * advisories plus both the human-readable AI prompt and structured JSON payload
 * that Phase 6 DraftEngine will consume.
 */
export function DesignBriefInspector({ brief }: DesignBriefInspectorProps) {
  const [view, setView] = useState<"prompt" | "json">("prompt");
  const [copied, setCopied] = useState(false);

  const jsonString = JSON.stringify(brief.structured, null, 2);
  const activeText = view === "prompt" ? brief.prompt : jsonString;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in insecure context — ignore silently.
    }
  };

  const { compatibility } = brief;

  return (
    <Card>
      <CardHeader className="flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">Compiled Design Brief Inspector</CardTitle>
            {compatibility.readyToGenerate ? (
              <Badge variant="success" mono>
                <CheckCircle2 />
                Ready
              </Badge>
            ) : (
              <Badge variant="warning" mono>
                <AlertTriangle />
                {compatibility.missingRequiredZones.length} required missing
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">
            Live structured JSON + prompt compiled from your blueprint, references, and zone swatches.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Design brief format"
            className="flex rounded-[var(--radius-control)] border border-line bg-surface-sunken p-0.5"
          >
            <button
              type="button"
              aria-pressed={view === "prompt"}
              onClick={() => setView("prompt")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                view === "prompt" ? "bg-surface-raised text-ink shadow-soft" : "text-ink-muted hover:text-ink",
              )}
            >
              <FileText className="size-3.5" />
              Prompt
            </button>
            <button
              type="button"
              aria-pressed={view === "json"}
              onClick={() => setView("json")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                view === "json" ? "bg-surface-raised text-ink shadow-soft" : "text-ink-muted hover:text-ink",
              )}
            >
              <Code2 className="size-3.5" />
              JSON
            </button>
          </div>

          <Button
            size="sm"
            variant="ghost"
            leadingIcon={copied ? <Check /> : <Copy />}
            onClick={handleCopy}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {/* Live compatibility & blueprint rule advisories */}
        {compatibility.advisories.length > 0 && (
          <ul aria-label="Compatibility advisories" className="flex flex-col gap-1.5">
            {compatibility.advisories.map((adv) => (
              <li
                key={adv.id}
                className={cn(
                  "flex items-start gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-xs",
                  adv.severity === "warning"
                    ? "border-warning/40 bg-warning-soft/45 text-warning"
                    : "border-line bg-surface-sunken/60 text-ink-muted",
                )}
              >
                {adv.severity === "warning" ? (
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                ) : (
                  <Info className="mt-0.5 size-3.5 shrink-0" />
                )}
                <span>{adv.message}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Live compiled output */}
        <pre
          data-testid="compiled-brief-output"
          className="max-h-80 overflow-auto rounded-[var(--radius-control)] border border-line bg-surface-sunken/70 p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-ink"
        >
          {activeText}
        </pre>
      </CardContent>
    </Card>
  );
}
