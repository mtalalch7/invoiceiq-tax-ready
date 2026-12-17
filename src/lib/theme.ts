import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "system";
export const THEME_KEY = "invoiceiq-theme";
const EVENT = "invoiceiq-theme-change";

/** Runs in <head> before the page paints, so there is no flash of the wrong theme. */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");var d=t==="dark"||((!t||t==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch { return "system"; }
}

export function resolveTheme(t: Theme, prefersDark: boolean): "light" | "dark" {
  return t === "system" ? (prefersDark ? "dark" : "light") : t;
}

const prefersDark = () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;

export function applyTheme(t: Theme) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", resolveTheme(t, prefersDark()) === "dark");
}

export function setTheme(t: Theme) {
  try { localStorage.setItem(THEME_KEY, t); } catch { /* storage unavailable */ }
  applyTheme(t);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => { if (readTheme() === "system") applyTheme("system"); cb(); };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  mq.addEventListener("change", onSystem);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); mq.removeEventListener("change", onSystem); };
}

export function useTheme(): { theme: Theme; resolved: "light" | "dark" } {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as Theme);
  const dark = useSyncExternalStore(subscribe, prefersDark, () => false);
  return { theme, resolved: resolveTheme(theme, dark) };
}
