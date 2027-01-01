/** Storage keys and theme constants shared by the inline boot script and React. */
export const THEME_STORAGE_KEY = "mtd-theme";
export const THEME_OPTIONS = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_OPTIONS)[number];

export function isThemePreference(value: string): value is ThemePreference {
  return (THEME_OPTIONS as readonly string[]).includes(value);
}

/** Apply a theme preference to <html>. Safe to call on the client only. */
export function applyTheme(pref: ThemePreference): void {
  const dark =
    pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

/**
 * Runs before first paint (inlined in <head>) to prevent a light→dark flash.
 * Keep in sync with applyTheme().
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}")||"system";var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;
