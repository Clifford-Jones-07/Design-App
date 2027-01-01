"use client";

import { Plus, X } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { Badge } from "@/components/ui";
import { MAX_REFERENCE_TAGS, normalizeTags } from "@/lib/validators/reference";
import { cn } from "@/lib/utils/cn";

export const SUGGESTED_REFERENCE_TAGS = [
  "wide-brim",
  "patchwork",
  "minimalist",
  "structured",
  "topstitched",
  "soft-brim",
  "heavy-canvas",
] as const;

export interface TagInputProps {
  id?: string;
  tags: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  showSuggestions?: boolean;
  className?: string;
}

/**
 * Interactive tag editor: supports Enter / comma to add tags, Backspace to remove
 * the last tag, click-to-remove pills, and optional quick-add suggestions.
 */
export function TagInput({
  id,
  tags,
  onChange,
  placeholder = "Add tag (e.g. wide-brim) and press Enter",
  showSuggestions = true,
  className,
}: TagInputProps) {
  const [draft, setDraft] = useState("");

  const commit = (raw: string) => {
    const added = normalizeTags(raw);
    if (added.length === 0) {
      setDraft("");
      return;
    }
    const merged = normalizeTags([...tags, ...added]);
    onChange(merged);
    setDraft("");
  };

  const remove = (target: string) => {
    onChange(tags.filter((t) => t !== target));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commit(draft);
    } else if (e.key === "Backspace" && !draft && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  };

  const availableSuggestions = SUGGESTED_REFERENCE_TAGS.filter((s) => !tags.includes(s));

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 py-1.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
        {tags.map((tag) => (
          <Badge key={tag} variant="kraft" mono className="gap-1 pr-1">
            #{tag}
            <button
              type="button"
              onClick={() => remove(tag)}
              aria-label={`Remove tag ${tag}`}
              className="rounded-full p-0.5 text-ink-muted hover:bg-surface-sunken hover:text-ink"
            >
              <X className="size-3" />
            </button>
          </Badge>
        ))}
        {tags.length < MAX_REFERENCE_TAGS && (
          <input
            id={id}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => {
              if (draft.trim()) commit(draft);
            }}
            placeholder={tags.length === 0 ? placeholder : "Add tag…"}
            className="min-w-[8rem] flex-1 bg-transparent py-1 text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
          />
        )}
      </div>

      {showSuggestions && availableSuggestions.length > 0 && tags.length < MAX_REFERENCE_TAGS && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">Quick tags:</span>
          {availableSuggestions.slice(0, 5).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => commit(suggestion)}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-sunken/70 px-2 py-0.5 font-mono text-[11px] text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              <Plus className="size-2.5" />
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
