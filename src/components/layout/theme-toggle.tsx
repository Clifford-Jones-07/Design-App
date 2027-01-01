"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useStoredValue } from "@/lib/utils/local-store";
import { applyTheme, isThemePreference, THEME_STORAGE_KEY, type ThemePreference } from "@/lib/utils/theme";

const NEXT: Record<ThemePreference, ThemePreference> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<ThemePreference, string> = { system: "System theme", light: "Light theme", dark: "Dark theme" };

/** Cycles system → light → dark. The boot script in <head> applies the stored value before paint. */
export function ThemeToggle() {
  const [pref, setPref] = useStoredValue<ThemePreference>(THEME_STORAGE_KEY, "system", isThemePreference);

  useEffect(() => {
    applyTheme(pref);
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  const Icon = pref === "dark" ? Moon : pref === "light" ? Sun : Monitor;

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setPref(NEXT[pref])}
      aria-label={`${LABEL[pref]} (click to switch to ${LABEL[NEXT[pref]].toLowerCase()})`}
      title={LABEL[pref]}
    >
      <Icon />
    </Button>
  );
}
