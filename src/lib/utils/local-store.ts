"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Tiny localStorage-backed store for UI preferences (theme, sidebar state,
 * active blueprint). Built on useSyncExternalStore so it is hydration-safe:
 * the server render uses `fallback`, then the client re-renders with the
 * stored value without mismatch warnings.
 */

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function readStoredValue(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStoredValue(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private mode / quota) — preference just won't persist.
  }
  listeners.forEach((l) => l());
}

export function useStoredValue<T extends string>(
  key: string,
  fallback: T,
  isValid?: (value: string) => value is T,
): [T, (next: T) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      const stored = readStoredValue(key);
      if (stored === null) return fallback;
      if (isValid) return isValid(stored) ? stored : fallback;
      return stored as T;
    },
    () => fallback,
  );
  const setValue = useCallback((next: T) => writeStoredValue(key, next), [key]);
  return [value, setValue];
}
