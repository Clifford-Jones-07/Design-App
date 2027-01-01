"use client";

import { Check, ChevronsUpDown, Lock } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { CATEGORY_META } from "@/data/categories";
import { cn } from "@/lib/utils/cn";
import { PRODUCT_CATEGORIES } from "@/types";
import { useBlueprints } from "./blueprint-context";
import { CategoryIcon } from "./category-icon";

/**
 * Category / blueprint switcher. Options come entirely from the registry
 * (via BlueprintProvider); categories without blueprints show as locked.
 */
export function BlueprintSwitcher({ className }: { className?: string }) {
  const { blueprints, active, setActiveId } = useBlueprints();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const activeMeta = active ? CATEGORY_META[active.category] : null;

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-full items-center gap-2.5 rounded-[var(--radius-control)] border border-line bg-surface-raised px-3 text-left shadow-soft transition-colors hover:border-line-strong"
      >
        {activeMeta && <CategoryIcon icon={activeMeta.icon} className="size-5 shrink-0 text-accent" aria-hidden />}
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
            {activeMeta?.label ?? "No blueprint"}
          </span>
          <span className="truncate text-sm font-semibold text-ink" data-testid="active-blueprint-name">
            {active?.name ?? "None registered"}
          </span>
        </span>
        <ChevronsUpDown className="ml-auto size-4 shrink-0 text-ink-subtle" aria-hidden />
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label="Product blueprint"
          className="absolute right-0 z-40 mt-2 w-72 animate-fade-in rounded-[var(--radius-card)] border border-line bg-surface-raised p-2 shadow-lifted"
        >
          {PRODUCT_CATEGORIES.map((category) => {
            const meta = CATEGORY_META[category];
            const items = blueprints.filter((b) => b.category === category);
            return (
              <div key={category} role="group" aria-label={meta.label} className="py-1">
                <div className="flex items-center gap-2 px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                  <CategoryIcon icon={meta.icon} className="size-3.5" aria-hidden />
                  {meta.label}
                </div>
                {items.length === 0 ? (
                  <div
                    role="option"
                    aria-selected={false}
                    aria-disabled="true"
                    className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-ink-subtle"
                  >
                    <Lock className="size-3.5" aria-hidden />
                    <span className="truncate">{meta.examples.join(", ")}</span>
                    <span className="ml-auto shrink-0 font-mono text-[10px] uppercase">Soon</span>
                  </div>
                ) : (
                  items.map((bp) => {
                    const selected = bp.id === active?.id;
                    return (
                      <button
                        key={bp.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setActiveId(bp.id);
                          setOpen(false);
                        }}
                        className={cn(
                          "flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-sm transition-colors",
                          selected ? "bg-accent-soft font-semibold text-accent" : "text-ink hover:bg-surface-sunken",
                        )}
                      >
                        <span className="flex-1 truncate">{bp.name}</span>
                        <span className="font-mono text-[11px] text-ink-subtle">{bp.zones.length} zones</span>
                        {selected && <Check className="size-4" aria-hidden />}
                      </button>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
