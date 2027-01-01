"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useStoredValue } from "@/lib/utils/local-store";
import type { ProductBlueprint } from "@/types";

const ACTIVE_BLUEPRINT_KEY = "mtd-active-blueprint";

interface BlueprintContextValue {
  /** All valid blueprints from the registry (passed down from the server). */
  blueprints: ProductBlueprint[];
  active: ProductBlueprint | null;
  setActiveId: (id: string) => void;
}

const BlueprintContext = createContext<BlueprintContextValue | null>(null);

/**
 * Provides registry blueprints to client components and tracks the active one
 * (persisted locally). Blueprints are loaded server-side via registry.ts and
 * passed in as props — nothing product-specific is hardcoded here.
 */
export function BlueprintProvider({ blueprints, children }: { blueprints: ProductBlueprint[]; children: ReactNode }) {
  const fallbackId = blueprints[0]?.id ?? "";
  const [activeId, setActiveId] = useStoredValue(ACTIVE_BLUEPRINT_KEY, fallbackId);

  const value = useMemo<BlueprintContextValue>(() => {
    const active = blueprints.find((b) => b.id === activeId) ?? blueprints[0] ?? null;
    return { blueprints, active, setActiveId };
  }, [blueprints, activeId, setActiveId]);

  return <BlueprintContext.Provider value={value}>{children}</BlueprintContext.Provider>;
}

export function useBlueprints(): BlueprintContextValue {
  const ctx = useContext(BlueprintContext);
  if (!ctx) throw new Error("useBlueprints must be used inside <BlueprintProvider>");
  return ctx;
}
