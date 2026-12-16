import { DEFAULT_LANG, isLang, langFromLocale, type Lang } from "../../lib/language";

export const LANG_STORAGE_KEY = "justino.lang";

/**
 * Language on first load: ?lang=en|es in the URL (shareable links), then the visitor's last
 * choice, then the browser language, then Spanish.
 */
export function initialLang(): Lang {
  if (typeof window === "undefined") return DEFAULT_LANG;
  const fromUrl = new URLSearchParams(window.location.search).get("lang");
  if (isLang(fromUrl)) return fromUrl;
  try {
    const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isLang(stored)) return stored;
  } catch {
    // Storage can be blocked (private mode); fall through.
  }
  return langFromLocale(window.navigator.language) ?? DEFAULT_LANG;
}
